import type { CheckinLookupMember, CheckinLookupTeam } from "@/types/checkin";

export type SearchMatchField = "pass" | "name" | "email" | "campus" | "team";

export interface RankedSearchMatch {
  readonly team: CheckinLookupTeam;
  readonly matchedMember: CheckinLookupMember | null;
  readonly matchedField: SearchMatchField;
  readonly matchedLabel: string | null;
  readonly matchedValue: string | null;
  readonly score: number;
}

interface IndexedMember {
  readonly raw: CheckinLookupMember;
  readonly memberCodeLower: string;
  readonly nameLower: string;
  readonly nameTokens: readonly string[];
  readonly emailLower: string;
  readonly emailLocal: string;
  readonly campusLower: string;
  readonly searchable: string;
}

export interface IndexedLookupTeam {
  readonly raw: CheckinLookupTeam;
  readonly teamCodeLower: string;
  readonly teamNumRaw: string;
  readonly teamNumTrimmed: string;
  readonly teamNameLower: string;
  readonly teamNameTokens: readonly string[];
  readonly universityLower: string;
  readonly members: readonly IndexedMember[];
  readonly allSearchable: string;
}

/**
 * Bounded LRU cache for search query results (zero external deps).
 */
export class SearchLruCache<T> {
  private readonly maxSize: number;
  private readonly map: Map<string, T>;

  public constructor(maxSize = 64) {
    this.maxSize = Math.max(8, maxSize);
    this.map = new Map<string, T>();
  }

  public get(key: string): T | undefined {
    const existing = this.map.get(key);
    if (existing === undefined) return undefined;
    // Refresh recency
    this.map.delete(key);
    this.map.set(key, existing);
    return existing;
  }

  public set(key: string, value: T): void {
    if (this.map.has(key)) {
      this.map.delete(key);
    } else if (this.map.size >= this.maxSize) {
      const oldestKey = this.map.keys().next().value;
      if (oldestKey !== undefined) {
        this.map.delete(oldestKey);
      }
    }
    this.map.set(key, value);
  }

  public clear(): void {
    this.map.clear();
  }

  public get size(): number {
    return this.map.size;
  }
}

export function normalizeSearchQuery(raw: string): string {
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function normalizeTeamCodeQuery(q: string): string {
  const passMatch = q.match(/^(?:inspt|inpt)-?(\d{1,6})#([1-3])$/i);
  if (passMatch) {
    return `inspt-${(passMatch[1] ?? "").padStart(4, "0")}#${passMatch[2]}`;
  }
  const teamMatch = q.match(/^(?:inspt|inpt)-?(\d{1,6})$/i);
  if (teamMatch) {
    return `inspt-${(teamMatch[1] ?? "").padStart(4, "0")}`;
  }
  return q.replace(/^inpt-/, "inspt-");
}

function extractTeamDigits(teamCodeLower: string): {
  readonly raw: string;
  readonly trimmed: string;
} {
  const match = teamCodeLower.match(/(\d+)$/);
  const raw = match?.[1] ?? "";
  const trimmed = raw.replace(/^0+/, "") || "0";
  return { raw, trimmed };
}

export function prepareSearchIndex(
  teams: readonly CheckinLookupTeam[]
): IndexedLookupTeam[] {
  return teams.map((team) => {
    const teamCodeLower = team.teamCode.toLowerCase();
    const { raw: teamNumRaw, trimmed: teamNumTrimmed } =
      extractTeamDigits(teamCodeLower);
    const teamNameLower = team.teamName.toLowerCase();
    const universityLower = team.universityName.toLowerCase();

    const members: IndexedMember[] = team.members.map((m) => {
      const memberCodeLower = m.memberCode.toLowerCase();
      const nameLower = m.preferredName.toLowerCase();
      const emailLower = (m.personalEmail ?? "").toLowerCase();
      const atIdx = emailLower.indexOf("@");
      const emailLocal = atIdx > 0 ? emailLower.slice(0, atIdx) : emailLower;
      const campusLower = m.campusId.toLowerCase();
      const searchable = `${memberCodeLower} ${nameLower} ${emailLower} ${campusLower}`;
      return {
        raw: m,
        memberCodeLower,
        nameLower,
        nameTokens: nameLower.split(/\s+/).filter(Boolean),
        emailLower,
        emailLocal,
        campusLower,
        searchable,
      };
    });

    const memberText = members.map((m) => m.searchable).join(" ");
    return {
      raw: team,
      teamCodeLower,
      teamNumRaw,
      teamNumTrimmed,
      teamNameLower,
      teamNameTokens: teamNameLower.split(/\s+/).filter(Boolean),
      universityLower,
      members,
      allSearchable: `${teamCodeLower} ${teamCodeLower.replace("inspt-", "inpt-")} ${teamNumTrimmed} ${teamNameLower} ${universityLower} ${memberText}`,
    };
  });
}

function tokenMatchesMember(token: string, member: IndexedMember): boolean {
  const codeNorm = normalizeTeamCodeQuery(token);
  return (
    member.memberCodeLower.includes(codeNorm) ||
    member.nameLower.includes(token) ||
    member.emailLower.includes(token) ||
    member.campusLower.includes(token)
  );
}

function scoreTeam(
  entry: IndexedLookupTeam,
  normalizedQuery: string,
  tokens: readonly string[]
): RankedSearchMatch | null {
  const codeNorm = normalizeTeamCodeQuery(normalizedQuery);
  const isDigitsOnly = /^\d{1,6}$/.test(normalizedQuery);

  // Every token must match somewhere in the team (multi-token support, e.g. "axion kasuni")
  for (const token of tokens) {
    const tokenCodeNorm = normalizeTeamCodeQuery(token);
    const inTeam =
      entry.allSearchable.includes(token) ||
      entry.teamCodeLower.includes(tokenCodeNorm) ||
      entry.members.some((m) => tokenMatchesMember(token, m));
    if (!inTeam) return null;
  }

  let bestScore = 0;
  let bestField: SearchMatchField = "team";
  let bestMember: CheckinLookupMember | null = null;
  let bestLabel: string | null = null;
  let bestValue: string | null = null;

  const consider = (
    score: number,
    field: SearchMatchField,
    member: CheckinLookupMember | null,
    label: string | null,
    value: string | null
  ) => {
    if (score > bestScore) {
      bestScore = score;
      bestField = field;
      bestMember = member;
      bestLabel = label;
      bestValue = value;
    }
  };

  // Team code / numeric matches
  if (entry.teamCodeLower === codeNorm) {
    consider(98, "team", null, null, entry.raw.teamCode);
  } else if (
    isDigitsOnly &&
    (entry.teamNumRaw === normalizedQuery.padStart(4, "0") ||
      entry.teamNumTrimmed === normalizedQuery.replace(/^0+/, ""))
  ) {
    consider(94, "team", null, null, entry.raw.teamCode);
  } else if (isDigitsOnly && entry.teamNumRaw.includes(normalizedQuery)) {
    consider(82, "team", null, null, entry.raw.teamCode);
  } else if (entry.teamCodeLower.includes(codeNorm)) {
    consider(78, "team", null, null, entry.raw.teamCode);
  }

  // Team name matches
  if (entry.teamNameLower === normalizedQuery) {
    consider(90, "team", null, null, entry.raw.teamName);
  } else if (entry.teamNameLower.startsWith(normalizedQuery)) {
    consider(72, "team", null, null, entry.raw.teamName);
  } else if (entry.teamNameTokens.some((t) => t.startsWith(normalizedQuery))) {
    consider(68, "team", null, null, entry.raw.teamName);
  } else if (entry.teamNameLower.includes(normalizedQuery)) {
    consider(62, "team", null, null, entry.raw.teamName);
  } else if (
    tokens.length > 1 &&
    tokens.some((t) => entry.teamNameLower.includes(t))
  ) {
    consider(55, "team", null, null, entry.raw.teamName);
  }

  // Member matches (highest specificity wins)
  for (const m of entry.members) {
    if (m.memberCodeLower === codeNorm) {
      consider(100, "pass", m.raw, "Pass Match", m.raw.memberCode);
      continue;
    }

    // Email (exact, prefix, local-part prefix, or partial substring like "name@gmail.c")
    if (m.emailLower) {
      if (m.emailLower === normalizedQuery) {
        consider(
          98,
          "email",
          m.raw,
          "Matched",
          m.raw.personalEmail ?? m.emailLower
        );
      } else if (m.emailLower.startsWith(normalizedQuery)) {
        consider(
          89,
          "email",
          m.raw,
          "Matched",
          m.raw.personalEmail ?? m.emailLower
        );
      } else if (
        normalizedQuery.length >= 2 &&
        m.emailLocal.startsWith(normalizedQuery)
      ) {
        consider(
          86,
          "email",
          m.raw,
          "Matched",
          m.raw.personalEmail ?? m.emailLower
        );
      } else if (m.emailLower.includes(normalizedQuery)) {
        consider(
          76,
          "email",
          m.raw,
          "Matched",
          m.raw.personalEmail ?? m.emailLower
        );
      }
    }

    // Name (exact, full prefix, token prefix, substring)
    if (m.nameLower === normalizedQuery) {
      consider(95, "name", m.raw, "Matched", m.raw.preferredName);
    } else if (m.nameLower.startsWith(normalizedQuery)) {
      consider(87, "name", m.raw, "Matched", m.raw.preferredName);
    } else if (m.nameTokens.some((t) => t.startsWith(normalizedQuery))) {
      consider(84, "name", m.raw, "Matched", m.raw.preferredName);
    } else if (m.nameLower.includes(normalizedQuery)) {
      consider(75, "name", m.raw, "Matched", m.raw.preferredName);
    }

    // Campus ID
    if (m.campusLower) {
      if (m.campusLower === normalizedQuery) {
        consider(92, "campus", m.raw, "ID Match", m.raw.campusId);
      } else if (m.campusLower.startsWith(normalizedQuery)) {
        consider(74, "campus", m.raw, "ID Match", m.raw.campusId);
      } else if (m.campusLower.includes(normalizedQuery)) {
        consider(70, "campus", m.raw, "ID Match", m.raw.campusId);
      }
    }

    // Multi-token fallback (e.g. "axion kasuni" -> highlights Kasuni)
    if (tokens.length > 1) {
      for (const token of tokens) {
        if (token.length < 2) continue;
        if (m.nameLower.includes(token)) {
          consider(79, "name", m.raw, "Matched", m.raw.preferredName);
        } else if (m.emailLower && m.emailLower.includes(token)) {
          consider(
            77,
            "email",
            m.raw,
            "Matched",
            m.raw.personalEmail ?? m.emailLower
          );
        } else if (m.campusLower.includes(token)) {
          consider(71, "campus", m.raw, "ID Match", m.raw.campusId);
        }
      }
    }
  }

  if (bestScore === 0) {
    // University-only match
    if (entry.universityLower.includes(normalizedQuery)) {
      consider(40, "team", null, null, entry.raw.universityName);
    } else {
      consider(30, "team", null, null, entry.raw.teamName);
    }
  }

  return {
    team: entry.raw,
    matchedMember: bestMember,
    matchedField: bestField,
    matchedLabel: bestLabel,
    matchedValue: bestValue,
    score: bestScore,
  };
}

export function searchIndexedTeams(
  index: readonly IndexedLookupTeam[],
  rawQuery: string,
  limit = 12
): RankedSearchMatch[] {
  const normalized = normalizeSearchQuery(rawQuery);
  if (!normalized) return [];
  const isDigitsOnly = /^\d{1,6}$/.test(normalized);
  if (!isDigitsOnly && normalized.length < 2) return [];

  const tokens = normalized.split(" ").filter(Boolean);
  if (tokens.length === 0) return [];

  const matches: RankedSearchMatch[] = [];
  for (const entry of index) {
    const scored = scoreTeam(entry, normalized, tokens);
    if (scored) {
      matches.push(scored);
    }
  }

  matches.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.team.teamCode.localeCompare(b.team.teamCode);
  });

  return matches.slice(0, limit);
}

export function rankAndAnnotateTeams(
  teams: readonly CheckinLookupTeam[],
  rawQuery: string,
  limit = 12
): RankedSearchMatch[] {
  return searchIndexedTeams(prepareSearchIndex(teams), rawQuery, limit);
}

