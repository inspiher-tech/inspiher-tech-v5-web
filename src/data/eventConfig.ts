import type {
  ActiveCountdownLabel,
  MilestoneStatus,
  RoadmapStep,
  SpeechCaptionTuple,
  VoiceCueEmphasis,
} from "@/types/site";

export const EVENT_TIMEZONE = "Asia/Colombo";
export const EVENT_UTC_OFFSET = "+05:30";
export const CLOSING_WINDOW_MS = 24 * 60 * 60 * 1000;

export interface EventPrize {
  readonly place: string;
  readonly amount: string;
}

export const EVENT_PRIZES: readonly EventPrize[] = [
  { place: "Champions", amount: "LKR 60,000" },
  { place: "1st Runners-up", amount: "LKR 45,000" },
  { place: "2nd Runners-up", amount: "LKR 30,000" },
];

export interface MilestoneConfig {
  readonly id: string;
  readonly startAt: string;
  readonly endAt: string;
  readonly activeCountdownLabel: ActiveCountdownLabel;
  readonly mode: "Online" | "Physical";
  readonly venue: string;
  readonly venuePill: string;
  readonly isFinal?: boolean;
  readonly title: string;
  readonly stageLabel: string;
  readonly outcomeTitle: string;
  readonly description: string;
}

const RAW_MILESTONES: readonly MilestoneConfig[] = [
  {
    id: "registrations",
    startAt: "2026-12-30T00:00:00+05:30",
    endAt: "2027-01-07T23:59:59+05:30",
    activeCountdownLabel: "ENDS IN",
    mode: "Online",
    venue: "Official Registration Portal",
    venuePill: "Online Portal",
    title: "Registrations",
    stageLabel: "Registrations",
    outcomeTitle: "Register Your Team",
    description:
      "Form teams of 3 female STEM/IT undergraduates from the same university for the competition. Workshops are open to male and female STEM/IT undergraduates.",
  },
  {
    id: "agentxplore-1",
    startAt: "2027-01-08T19:00:00+05:30",
    endAt: "2027-01-08T21:05:00+05:30",
    activeCountdownLabel: "ENDS IN",
    mode: "Online",
    venue: "Zoom",
    venuePill: "Zoom",
    title: "AgentXplore Session 1",
    stageLabel: "AgentXplore · Session 1",
    outcomeTitle: "Explore AI Agent Foundations",
    description:
      "Guided online workshop introducing how intelligent AI agents operate, core architectures, and practical sustainability applications.",
  },
  {
    id: "agentxplore-2",
    startAt: "2027-01-11T19:00:00+05:30",
    endAt: "2027-01-11T21:05:00+05:30",
    activeCountdownLabel: "ENDS IN",
    mode: "Online",
    venue: "Zoom",
    venuePill: "Zoom",
    title: "AgentXplore Session 2",
    stageLabel: "AgentXplore · Session 2",
    outcomeTitle: "Build & Test Custom Agents",
    description:
      "Hands-on session deepening agent customisation, tool integration, and testing workflows ahead of Phase 1.",
  },
  {
    id: "phase-1-agent-forge",
    startAt: "2027-01-12T00:00:00+05:30",
    endAt: "2027-01-22T23:59:59+05:30",
    activeCountdownLabel: "ENDS IN",
    mode: "Online",
    venue: "Official Submission Portal",
    venuePill: "Online Portal",
    title: "Phase 1: Agent Forge",
    stageLabel: "Phase 1 · Agent Forge",
    outcomeTitle: "Submit Your Preliminary AI Agent",
    description:
      "Build and submit a functional beginner-level AI agent solving a real-world problem. Submission and shortlisting details will be shared with registered teams.",
  },
  {
    id: "agentxplore-3",
    startAt: "2027-01-30T19:00:00+05:30",
    endAt: "2027-01-30T21:05:00+05:30",
    activeCountdownLabel: "ENDS IN",
    mode: "Online",
    venue: "Zoom",
    venuePill: "Zoom",
    title: "AgentXplore Session 3: Quiz-Prep Webinar",
    stageLabel: "AgentXplore · Session 3",
    outcomeTitle: "Prepare for the Phase 2 Quiz",
    description:
      "Interactive quiz-prep webinar and Q&A reinforcing key Agentic AI concepts ahead of the Phase 2 online quiz.",
  },
  {
    id: "phase-2-agentpulse",
    startAt: "2027-02-01T19:00:00+05:30",
    endAt: "2027-02-01T21:15:00+05:30",
    activeCountdownLabel: "ENDS IN",
    mode: "Online",
    venue: "Zoom",
    venuePill: "Zoom",
    title: "Phase 2: AgentPulse",
    stageLabel: "Phase 2 · AgentPulse",
    outcomeTitle: "Compete in the Online Quiz",
    description:
      "Timed online quiz evaluating algorithmic thinking, logical reasoning, mathematical aptitude, and AI-driven decision-making.",
  },
  {
    id: "phase-3-agentrix",
    startAt: "2027-02-13T08:30:00+05:30",
    endAt: "2027-02-13T17:30:00+05:30",
    activeCountdownLabel: "ENDS IN",
    mode: "Physical",
    venue: "FF8 Hall, SLTC Premises, Padukka",
    venuePill: "FF8 Hall, SLTC, Padukka",
    isFinal: true,
    title: "Phase 3: Agentrix",
    stageLabel: "Phase 3 · Agentrix",
    outcomeTitle: "Hackathon & Closing Ceremony",
    description:
      "Finalists build and pitch Agentic AI for Sustainability solutions for LKR 60,000, LKR 45,000, and LKR 30,000 prizes. Bring laptops and chargers.",
  },
];

export interface ColomboParts {
  readonly year: number;
  readonly monthNum: number;
  readonly monthShort: string;
  readonly monthLong: string;
  readonly day: number;
  readonly time12: string;
}

const FALLBACK_PARTS: ColomboParts = {
  year: 2027,
  monthNum: 1,
  monthShort: "Jan",
  monthLong: "January",
  day: 1,
  time12: "12:00 AM",
};

const DATE_PARTS_FMT = new Intl.DateTimeFormat("en-GB", {
  timeZone: EVENT_TIMEZONE,
  year: "numeric",
  month: "short",
  day: "numeric",
});

const MONTH_LONG_FMT = new Intl.DateTimeFormat("en-GB", {
  timeZone: EVENT_TIMEZONE,
  month: "long",
});

const MONTH_NUM_FMT = new Intl.DateTimeFormat("en-GB", {
  timeZone: EVENT_TIMEZONE,
  month: "numeric",
});

const TIME_FMT = new Intl.DateTimeFormat("en-US", {
  timeZone: EVENT_TIMEZONE,
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

export function isValidIsoTimestamp(iso: string): boolean {
  return Number.isFinite(Date.parse(iso));
}

export function getColomboParts(iso: string): ColomboParts {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) {
    return FALLBACK_PARTS;
  }
  const date = new Date(ms);
  const parts = DATE_PARTS_FMT.formatToParts(date);
  const year = Number(parts.find((p) => p.type === "year")?.value ?? 2027);
  const monthShort = parts.find((p) => p.type === "month")?.value ?? "Jan";
  const day = Number(parts.find((p) => p.type === "day")?.value ?? 1);
  const monthNum = Number(MONTH_NUM_FMT.format(date));
  const monthLong = MONTH_LONG_FMT.format(date);
  const time12 = TIME_FMT.format(date);
  return { year, monthNum, monthShort, monthLong, day, time12 };
}

export function formatColomboDateShort(iso: string): string {
  if (!isValidIsoTimestamp(iso)) return "Schedule updating";
  const p = getColomboParts(iso);
  return `${p.day} ${p.monthShort} ${p.year}`;
}

export function formatColomboDateLong(iso: string): string {
  if (!isValidIsoTimestamp(iso)) return "Schedule updating";
  const p = getColomboParts(iso);
  return `${p.day} ${p.monthLong} ${p.year}`;
}

export function formatColomboDateRange(startAt: string, endAt: string): string {
  const startMs = Date.parse(startAt);
  const endMs = Date.parse(endAt);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) {
    return "Schedule updating";
  }

  const s = getColomboParts(startAt);
  const e = getColomboParts(endAt);

  if (s.year === e.year && s.monthNum === e.monthNum && s.day === e.day) {
    return `${s.day} ${s.monthShort} ${s.year} · ${s.time12} - ${e.time12}`;
  }

  if (s.year === e.year && s.monthNum === e.monthNum) {
    return `${s.day} - ${e.day} ${s.monthShort} ${s.year}`;
  }

  return `${s.day} ${s.monthShort} ${s.year} - ${e.day} ${e.monthShort} ${e.year}`;
}

export interface ResolvedMilestoneTiming {
  readonly status: MilestoneStatus;
  readonly statusLabel: "UPCOMING" | "ACTIVE" | "CLOSING" | "COMPLETED";
  readonly countdownLabel: "STARTS IN" | "ENDS IN" | "CLOSING IN" | "COMPLETED";
  readonly targetIso: string;
  readonly targetMs: number;
  readonly dd: string;
  readonly hh: string;
  readonly mm: string;
  readonly ss: string;
  readonly isCompleted: boolean;
  readonly isInvalid: boolean;
}

export function resolveMilestoneTiming(
  milestone: Pick<MilestoneConfig, "startAt" | "endAt" | "activeCountdownLabel">,
  nowMs: number
): ResolvedMilestoneTiming {
  const startMs = Date.parse(milestone.startAt);
  const endMs = Date.parse(milestone.endAt);

  if (
    !Number.isFinite(startMs) ||
    !Number.isFinite(endMs) ||
    endMs < startMs ||
    !Number.isFinite(nowMs)
  ) {
    return {
      status: "upcoming",
      statusLabel: "UPCOMING",
      countdownLabel: "STARTS IN",
      targetIso: milestone.startAt,
      targetMs: 0,
      dd: "--",
      hh: "--",
      mm: "--",
      ss: "--",
      isCompleted: false,
      isInvalid: true,
    };
  }

  if (nowMs > endMs) {
    return {
      status: "completed",
      statusLabel: "COMPLETED",
      countdownLabel: "COMPLETED",
      targetIso: milestone.endAt,
      targetMs: endMs,
      dd: "00",
      hh: "00",
      mm: "00",
      ss: "00",
      isCompleted: true,
      isInvalid: false,
    };
  }

  const isActive = nowMs >= startMs;
  const isClosing = isActive && endMs - nowMs <= CLOSING_WINDOW_MS;
  const targetIso = isActive ? milestone.endAt : milestone.startAt;
  const targetMs = isActive ? endMs : startMs;
  const remainingSeconds = Math.max(0, Math.floor((targetMs - nowMs) / 1000));

  return {
    status: isClosing ? "closing" : isActive ? "active" : "upcoming",
    statusLabel: isClosing ? "CLOSING" : isActive ? "ACTIVE" : "UPCOMING",
    countdownLabel: isClosing
      ? "CLOSING IN"
      : isActive
        ? milestone.activeCountdownLabel
        : "STARTS IN",
    targetIso,
    targetMs,
    dd: String(Math.floor(remainingSeconds / 86400)).padStart(2, "0"),
    hh: String(Math.floor(remainingSeconds / 3600) % 24).padStart(2, "0"),
    mm: String(Math.floor(remainingSeconds / 60) % 60).padStart(2, "0"),
    ss: String(remainingSeconds % 60).padStart(2, "0"),
    isCompleted: false,
    isInvalid: false,
  };
}

const SORTED_MILESTONES: readonly MilestoneConfig[] = [...RAW_MILESTONES].sort(
  (a, b) => Date.parse(a.startAt) - Date.parse(b.startAt)
);

export const EVENT_MILESTONES: readonly RoadmapStep[] = SORTED_MILESTONES.map(
  (item, idx) => ({
    id: item.id,
    index: idx,
    numberLabel: String(idx + 1).padStart(2, "0"),
    startAt: item.startAt,
    endAt: item.endAt,
    dateRangeLabel: formatColomboDateRange(item.startAt, item.endAt),
    activeCountdownLabel: item.activeCountdownLabel,
    mode: item.mode,
    venue: item.venue,
    venuePill: item.venuePill,
    isFinal: item.isFinal,
    title: item.title,
    stageLabel: item.stageLabel,
    outcomeTitle: item.outcomeTitle,
    description: item.description,
  })
);

const firstMilestone = EVENT_MILESTONES[0]!;
const finalMilestone =
  EVENT_MILESTONES.find((m) => m.isFinal) ??
  EVENT_MILESTONES[EVENT_MILESTONES.length - 1]!;
const phase1Milestone = EVENT_MILESTONES.find(
  (m) => m.id === "phase-1-agent-forge"
);
const phase2Milestone = EVENT_MILESTONES.find(
  (m) => m.id === "phase-2-agentpulse"
);
const workshopMilestones = EVENT_MILESTONES.filter((m) =>
  m.id.startsWith("agentxplore-")
);

export const EVENT_START_ISO = firstMilestone.startAt;
export const EVENT_END_ISO = finalMilestone.endAt;
export const EVENT_FINAL_TARGET_ISO = finalMilestone.startAt;
export const EVENT_FINAL_DATE_LABEL = formatColomboDateShort(finalMilestone.startAt);
export const EVENT_FINAL_VENUE = finalMilestone.venue;
export const EVENT_PHASE1_DEADLINE_LONG = phase1Milestone
  ? formatColomboDateLong(phase1Milestone.endAt)
  : "22 January 2027";

export const FAQ_TIMELINE_LINES: readonly string[] = [
  `Registrations: ${firstMilestone.dateRangeLabel} (${firstMilestone.venuePill}).`,
  `AgentXplore Workshops: ${workshopMilestones
    .map((m) => formatColomboDateShort(m.startAt))
    .join(", ")} (Quiz-Prep Webinar on ${
    workshopMilestones[workshopMilestones.length - 1]
      ? formatColomboDateShort(
          workshopMilestones[workshopMilestones.length - 1]!.startAt
        )
      : "30 Jan 2027"
  }, Zoom).`,
  `${phase1Milestone ? `Phase 1 (Agent Forge): ${phase1Milestone.dateRangeLabel}` : "Phase 1 (Agent Forge)"} & ${
    phase2Milestone ? `Phase 2 (AgentPulse): ${phase2Milestone.dateRangeLabel}` : "Phase 2 (AgentPulse)"
  }.`,
  `Phase 3 (Agentrix Hackathon & Closing): ${finalMilestone.dateRangeLabel} (${finalMilestone.venue}).`,
];

const ORDINAL_WORDS: Record<number, string> = {
  1: "first",
  2: "second",
  3: "third",
  4: "fourth",
  5: "fifth",
  6: "sixth",
  7: "seventh",
  8: "eighth",
  9: "ninth",
  10: "tenth",
  11: "eleventh",
  12: "twelfth",
  13: "thirteenth",
  14: "fourteenth",
  15: "fifteenth",
  16: "sixteenth",
  17: "seventeenth",
  18: "eighteenth",
  19: "nineteenth",
  20: "twentieth",
  21: "twenty-first",
  22: "twenty-second",
  23: "twenty-third",
  24: "twenty-fourth",
  25: "twenty-fifth",
  26: "twenty-sixth",
  27: "twenty-seventh",
  28: "twenty-eighth",
  29: "twenty-ninth",
  30: "thirtieth",
  31: "thirty-first",
};

function toSpokenOrdinal(day: number): string {
  return ORDINAL_WORDS[day] ?? `${day}`;
}

export interface VoiceNarrationCue {
  readonly id: string;
  readonly startSec: number;
  readonly endSec: number;
  readonly text: string;
  readonly emphasis: VoiceCueEmphasis;
}

export function buildVoiceNarrationCues(
  milestones: readonly Pick<MilestoneConfig, "id" | "startAt" | "venue" | "isFinal">[]
): readonly VoiceNarrationCue[] {
  const workshops = milestones.filter((m) => m.id.startsWith("agentxplore-"));
  const finalStep =
    milestones.find((m) => m.isFinal) ?? milestones[milestones.length - 1]!;

  const workshopOrdinals = workshops.map((m) =>
    toSpokenOrdinal(getColomboParts(m.startAt).day)
  );
  const workshopMonth = workshops[0]
    ? getColomboParts(workshops[0].startAt).monthLong
    : "January";
  const workshopList =
    workshopOrdinals.length >= 2
      ? `${workshopOrdinals.slice(0, -1).join(", ")}, and ${
          workshopOrdinals[workshopOrdinals.length - 1]
        }`
      : workshopOrdinals[0] ?? "eighth";

  const finalParts = getColomboParts(finalStep.startAt);
  const finalSpokenDate = `${toSpokenOrdinal(finalParts.day)} of ${finalParts.monthLong}`;

  return [
    {
      id: "cue-01",
      startSec: 0.08,
      endSec: 3.46,
      text: "Hi there, and welcome to InspiHER{Tech} version five!",
      emphasis: "welcome",
    },
    {
      id: "cue-02",
      startSec: 3.76,
      endSec: 5.12,
      text: "I'm so glad you're here.",
      emphasis: "warm",
    },
    {
      id: "cue-03",
      startSec: 5.42,
      endSec: 10.65,
      text: "This is an Agentic AI coding competition for female undergraduates in STEM and IT.",
      emphasis: "mission",
    },
    {
      id: "cue-04",
      startSec: 10.95,
      endSec: 15.31,
      text: "It's organised by the IEEE Women in Engineering group of SLTC.",
      emphasis: "host",
    },
    {
      id: "cue-05",
      startSec: 15.61,
      endSec: 21.3,
      text: `We learn together on Zoom through AgentXplore on the ${workshopList} of ${workshopMonth}.`,
      emphasis: "workshops",
    },
    {
      id: "cue-06",
      startSec: 21.6,
      endSec: 29.08,
      text: `After two online phases, we meet on the ${finalSpokenDate} at ${finalStep.venue}.`,
      emphasis: "finals",
    },
    {
      id: "cue-07",
      startSec: 29.38,
      endSec: 33.72,
      text: "Bring your curiosity, work with your team, and build something that matters.",
      emphasis: "inspire",
    },
    {
      id: "cue-08",
      startSec: 34.02,
      endSec: 38.83,
      text: "Scroll down to explore the roadmap. The future is waiting on you!",
      emphasis: "cta",
    },
  ];
}

export const VOICE_NARRATION_CUES: readonly VoiceNarrationCue[] =
  buildVoiceNarrationCues(EVENT_MILESTONES);

export const VOICE_CAPTION_TUPLES: readonly SpeechCaptionTuple[] =
  VOICE_NARRATION_CUES.map(
    (cue) => [cue.startSec, cue.endSec, cue.text] as const
  );

export const VOICE_CUE_EMPHASES: readonly VoiceCueEmphasis[] =
  VOICE_NARRATION_CUES.map((cue) => cue.emphasis);

export const VOICE_REGENERATION_MANIFEST = {
  version: "5.0.0",
  timeZone: EVENT_TIMEZONE,
  audioPath: "/audio/welcome-voice.mp3",
  fps: 30,
  totalDurationSec: 39.08,
  cues: VOICE_NARRATION_CUES,
} as const;
