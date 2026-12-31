import zlib from "node:zlib";
import type { ExportTeamRecord } from "@/server/registration/repositories/RegistrationRepository";

/**
 * Zero-dependency OOXML (.xlsx) workbook builder using built-in node:zlib.
 * Produces the exact 4-sheet layout of Registration_Summary.xlsx labeled for
 * InspiHER{Tech} V5.0:
 *   1. University Wise
 *   2. Teams
 *   3. University Tables
 *   4. University Member Details
 */

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc = CRC32_TABLE[(crc ^ buf[i]!) & 0xff]! ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

interface ZipEntry {
  readonly name: string;
  readonly data: Buffer;
}

function buildZipBuffer(entries: readonly ZipEntry[]): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  // Fixed DOS timestamp (2026-12-31 00:00:00) for deterministic output
  const dosTime = 0;
  const dosDate = ((2026 - 1980) << 9) | (12 << 5) | 31;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, "utf8");
    const uncompressed = entry.data;
    const compressed = zlib.deflateRawSync(uncompressed, { level: 6 });
    const crc = crc32(uncompressed);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4); // version needed
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    localHeader.writeUInt16LE(8, 8); // deflate
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(uncompressed.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, compressed);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4); // version made by
    centralHeader.writeUInt16LE(20, 6); // version needed
    centralHeader.writeUInt16LE(0x0800, 8); // UTF-8
    centralHeader.writeUInt16LE(8, 10); // deflate
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(uncompressed.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30); // extra length
    centralHeader.writeUInt16LE(0, 32); // comment length
    centralHeader.writeUInt16LE(0, 34); // disk number
    centralHeader.writeUInt16LE(0, 36); // internal attrs
    centralHeader.writeUInt32LE(0, 38); // external attrs
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compressed.length;
  }

  const centralDirBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDirBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDirBuf, eocd]);
}

function escapeXml(raw: string): string {
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Neutralizes spreadsheet formula injection (CWE-1236) while keeping valid
 * international phone numbers (e.g. "+94771234567") readable in text cells.
 */
function sanitizeSpreadsheetText(raw: string, allowPhonePlus = false): string {
  const cleaned = raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
  if (!cleaned) return "";
  if (allowPhonePlus && /^\+\d{7,15}$/.test(cleaned)) {
    return cleaned;
  }
  const firstChar = cleaned[0]!;
  if (
    firstChar === "=" ||
    firstChar === "+" ||
    firstChar === "-" ||
    firstChar === "@" ||
    firstChar === "\t" ||
    firstChar === "\r"
  ) {
    return `'${cleaned}`;
  }
  return cleaned;
}

function colLetter(index1Based: number): string {
  let n = index1Based;
  let result = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

function textCell(
  ref: string,
  value: string,
  styleIndex: number,
  options?: { readonly allowPhonePlus?: boolean }
): string {
  const safe = sanitizeSpreadsheetText(value, options?.allowPhonePlus ?? false);
  const preserve =
    safe.startsWith(" ") || safe.endsWith(" ") ? ' xml:space="preserve"' : "";
  return `<c r="${ref}" s="${styleIndex}" t="inlineStr"><is><t${preserve}>${escapeXml(safe)}</t></is></c>`;
}

function numCell(ref: string, value: number, styleIndex: number): string {
  return `<c r="${ref}" s="${styleIndex}"><v>${Number.isFinite(value) ? value : 0}</v></c>`;
}

function formulaNumCell(
  ref: string,
  formula: string,
  cachedValue: number,
  styleIndex: number
): string {
  return `<c r="${ref}" s="${styleIndex}"><f>${escapeXml(formula)}</f><v>${Number.isFinite(cachedValue) ? cachedValue : 0}</v></c>`;
}

function formulaStrCell(
  ref: string,
  formula: string,
  cachedValue: string,
  styleIndex: number
): string {
  return `<c r="${ref}" s="${styleIndex}" t="str"><f>${escapeXml(formula)}</f><v>${escapeXml(cachedValue)}</v></c>`;
}

function emptyStyledCell(ref: string, styleIndex: number): string {
  return `<c r="${ref}" s="${styleIndex}"/>`;
}

// Style indices matching BUILD_STYLES_XML below
const S = {
  HEADER: 1, // Arial 11 bold white, fill #FF1F4E78, center/center, thin border
  CELL_CENTER: 2, // Arial 11, center, thin border
  CELL_LEFT: 3, // Arial 11, left, thin border
  CELL_LEFT_WRAP: 4, // Arial 11, left wrap, thin border
  CELL_TEXT_CENTER: 5, // Arial 11, '@' text format, center, thin border
  TOTAL_LABEL: 6, // Arial 11 bold, fill #FFDDEBF7, left, thin border
  TOTAL_CENTER: 7, // Arial 11 bold, fill #FFDDEBF7, center, thin border
  BANNER: 8, // Arial 13 bold white, fill #FF2E75B6, left/center, thin border
  BANNER_FILL: 9, // Merged sibling cell fill #FF2E75B6, thin border
  TOTAL_RIGHT: 10, // Arial 11 bold, fill #FFDDEBF7, right, thin border
} as const;

const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="5">
    <font><sz val="11"/><name val="Arial"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Arial"/></font>
    <font><b/><sz val="11"/><name val="Arial"/></font>
    <font><b/><sz val="13"/><color rgb="FFFFFFFF"/><name val="Arial"/></font>
    <font><i/><sz val="9"/><color rgb="FF595959"/><name val="Arial"/></font>
  </fonts>
  <fills count="5">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1F4E78"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFDDEBF7"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF2E75B6"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFBFBFBF"/></left>
      <right style="thin"><color rgb="FFBFBFBF"/></right>
      <top style="thin"><color rgb="FFBFBFBF"/></top>
      <bottom style="thin"><color rgb="FFBFBFBF"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="11">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="49" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
  </cellXfs>
  <cellStyles count="1">
    <cellStyle name="Normal" xfId="0" builtinId="0"/>
  </cellStyles>
</styleSheet>`;

interface UniversityGroup {
  readonly universityName: string;
  readonly teams: readonly ExportTeamRecord[];
  readonly totalMembers: number;
}

function groupTeamsByUniversity(
  teams: readonly ExportTeamRecord[]
): UniversityGroup[] {
  const map = new Map<string, ExportTeamRecord[]>();
  for (const team of teams) {
    const key = team.universityName.trim() || "Unspecified University";
    const list = map.get(key) ?? [];
    list.push(team);
    map.set(key, list);
  }

  return Array.from(map.entries())
    .map(([universityName, groupTeams]) => {
      const sortedTeams = [...groupTeams].sort((a, b) =>
        a.teamCode.localeCompare(b.teamCode)
      );
      const totalMembers = sortedTeams.reduce(
        (acc, t) => acc + t.members.length,
        0
      );
      return { universityName, teams: sortedTeams, totalMembers };
    })
    .sort((a, b) => {
      if (b.teams.length !== a.teams.length)
        return b.teams.length - a.teams.length;
      if (b.totalMembers !== a.totalMembers)
        return b.totalMembers - a.totalMembers;
      return a.universityName.localeCompare(b.universityName);
    });
}

function wrapWorksheetXml(options: {
  readonly dimensionRef: string;
  readonly freezeTopRow?: boolean;
  readonly colsXml: string;
  readonly rowsXml: string;
  readonly autoFilterRef?: string;
  readonly mergeRefs?: readonly string[];
}): string {
  const paneXml = options.freezeTopRow
    ? `<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>`
    : "";
  const autoFilterXml = options.autoFilterRef
    ? `<autoFilter ref="${options.autoFilterRef}"/>`
    : "";
  const mergeXml =
    options.mergeRefs && options.mergeRefs.length > 0
      ? `<mergeCells count="${options.mergeRefs.length}">${options.mergeRefs
          .map((m) => `<mergeCell ref="${m}"/>`)
          .join("")}</mergeCells>`
      : "";

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <dimension ref="${options.dimensionRef}"/>
  <sheetViews>
    <sheetView workbookViewId="0">${paneXml}</sheetView>
  </sheetViews>
  <sheetFormatPr defaultRowHeight="18"/>
  <cols>${options.colsXml}</cols>
  <sheetData>${options.rowsXml}</sheetData>
  ${autoFilterXml}
  ${mergeXml}
</worksheet>`;
}

function buildUniversityWiseSheet(
  groups: readonly UniversityGroup[],
  teamsLastRow: number
): string {
  const rows: string[] = [];
  rows.push(
    `<row r="1" ht="24" customHeight="1">` +
      textCell("A1", "University", S.HEADER) +
      textCell("B1", "Teams", S.HEADER) +
      textCell("C1", "Members", S.HEADER) +
      `</row>`
  );

  const safeTeamsEnd = Math.max(teamsLastRow, 2);
  let r = 2;
  let totalTeams = 0;
  let totalMembers = 0;

  for (const group of groups) {
    totalTeams += group.teams.length;
    totalMembers += group.totalMembers;
    rows.push(
      `<row r="${r}" ht="20" customHeight="1">` +
        textCell(`A${r}`, group.universityName, S.CELL_LEFT) +
        formulaNumCell(
          `B${r}`,
          `COUNTIF(Teams!$D$2:$D$${safeTeamsEnd},A${r})`,
          group.teams.length,
          S.CELL_CENTER
        ) +
        formulaNumCell(
          `C${r}`,
          `SUMIF(Teams!$D$2:$D$${safeTeamsEnd},A${r},Teams!$E$2:$E$${safeTeamsEnd})`,
          group.totalMembers,
          S.CELL_CENTER
        ) +
        `</row>`
    );
    r += 1;
  }

  const totalRow = r;
  const sumRangeEnd = Math.max(totalRow - 1, 2);
  const teamsFormula =
    groups.length > 0 ? `SUM(B2:B${sumRangeEnd})` : "0";
  const membersFormula =
    groups.length > 0 ? `SUM(C2:C${sumRangeEnd})` : "0";

  rows.push(
    `<row r="${totalRow}" ht="22" customHeight="1">` +
      textCell(`A${totalRow}`, "TOTAL", S.TOTAL_LABEL) +
      formulaNumCell(`B${totalRow}`, teamsFormula, totalTeams, S.TOTAL_CENTER) +
      formulaNumCell(
        `C${totalRow}`,
        membersFormula,
        totalMembers,
        S.TOTAL_CENTER
      ) +
      `</row>`
  );

  return wrapWorksheetXml({
    dimensionRef: `A1:C${totalRow}`,
    freezeTopRow: true,
    colsXml:
      `<col min="1" max="1" width="58" customWidth="1"/>` +
      `<col min="2" max="3" width="14" customWidth="1"/>`,
    rowsXml: rows.join(""),
  });
}

function buildTeamsSheet(teams: readonly ExportTeamRecord[]): {
  readonly xml: string;
  readonly lastRow: number;
} {
  const rows: string[] = [];
  rows.push(
    `<row r="1" ht="24" customHeight="1">` +
      textCell("A1", "No", S.HEADER) +
      textCell("B1", "Reg No", S.HEADER) +
      textCell("C1", "Team Name", S.HEADER) +
      textCell("D1", "University", S.HEADER) +
      textCell("E1", "Member Count", S.HEADER) +
      `</row>`
  );

  const sortedTeams = [...teams].sort((a, b) =>
    a.teamCode.localeCompare(b.teamCode)
  );
  let r = 2;
  sortedTeams.forEach((team, idx) => {
    const memberCount = team.members.length;
    rows.push(
      `<row r="${r}" ht="20" customHeight="1">` +
        numCell(`A${r}`, idx + 1, S.CELL_CENTER) +
        textCell(`B${r}`, team.teamCode, S.CELL_CENTER) +
        textCell(`C${r}`, team.teamName, S.CELL_LEFT) +
        textCell(`D${r}`, team.universityName, S.CELL_LEFT) +
        numCell(`E${r}`, memberCount, S.CELL_CENTER) +
        `</row>`
    );
    r += 1;
  });

  const lastRow = Math.max(r - 1, 1);
  return {
    lastRow,
    xml: wrapWorksheetXml({
      dimensionRef: `A1:E${lastRow}`,
      freezeTopRow: true,
      autoFilterRef: `A1:E${lastRow}`,
      colsXml:
        `<col min="1" max="1" width="6" customWidth="1"/>` +
        `<col min="2" max="2" width="16" customWidth="1"/>` +
        `<col min="3" max="3" width="26" customWidth="1"/>` +
        `<col min="4" max="4" width="42" customWidth="1"/>` +
        `<col min="5" max="5" width="15" customWidth="1"/>`,
      rowsXml: rows.join(""),
    }),
  };
}

function buildUniversityTablesSheet(
  groups: readonly UniversityGroup[]
): string {
  const rows: string[] = [];
  const mergeRefs: string[] = [];
  let r = 1;

  if (groups.length === 0) {
    rows.push(
      `<row r="1" ht="24" customHeight="1">` +
        textCell("A1", "No", S.HEADER) +
        textCell("B1", "Reg No", S.HEADER) +
        textCell("C1", "Team Name", S.HEADER) +
        textCell("D1", "Members", S.HEADER) +
        textCell("E1", "Member Names", S.HEADER) +
        `</row>`
    );
  } else {
    groups.forEach((group, groupIdx) => {
      if (groupIdx > 0) {
        r += 2; // 2 blank rows between university groups
      }

      // Banner row merged A<r>:E<r>
      rows.push(
        `<row r="${r}" ht="26" customHeight="1">` +
          textCell(`A${r}`, group.universityName, S.BANNER) +
          emptyStyledCell(`B${r}`, S.BANNER_FILL) +
          emptyStyledCell(`C${r}`, S.BANNER_FILL) +
          emptyStyledCell(`D${r}`, S.BANNER_FILL) +
          emptyStyledCell(`E${r}`, S.BANNER_FILL) +
          `</row>`
      );
      mergeRefs.push(`A${r}:E${r}`);
      r += 1;

      // Table header row
      rows.push(
        `<row r="${r}" ht="22" customHeight="1">` +
          textCell(`A${r}`, "No", S.HEADER) +
          textCell(`B${r}`, "Reg No", S.HEADER) +
          textCell(`C${r}`, "Team Name", S.HEADER) +
          textCell(`D${r}`, "Members", S.HEADER) +
          textCell(`E${r}`, "Member Names", S.HEADER) +
          `</row>`
      );
      r += 1;

      const dataStart = r;
      group.teams.forEach((team, idx) => {
        const memberNames = team.members.map((m) => m.preferredName).join(", ");
        rows.push(
          `<row r="${r}" ht="21" customHeight="1">` +
            numCell(`A${r}`, idx + 1, S.CELL_CENTER) +
            textCell(`B${r}`, team.teamCode, S.CELL_CENTER) +
            textCell(`C${r}`, team.teamName, S.CELL_LEFT) +
            numCell(`D${r}`, team.members.length, S.CELL_CENTER) +
            textCell(`E${r}`, memberNames, S.CELL_LEFT_WRAP) +
            `</row>`
        );
        r += 1;
      });
      const dataEnd = r - 1;

      const teamCountLabel = `${group.teams.length} teams`;
      rows.push(
        `<row r="${r}" ht="21" customHeight="1">` +
          emptyStyledCell(`A${r}`, S.TOTAL_LABEL) +
          textCell(`B${r}`, "Total", S.TOTAL_LABEL) +
          formulaStrCell(
            `C${r}`,
            `COUNTA(C${dataStart}:C${dataEnd})&" teams"`,
            teamCountLabel,
            S.TOTAL_LABEL
          ) +
          formulaNumCell(
            `D${r}`,
            `SUM(D${dataStart}:D${dataEnd})`,
            group.totalMembers,
            S.TOTAL_CENTER
          ) +
          emptyStyledCell(`E${r}`, S.TOTAL_LABEL) +
          `</row>`
      );
      r += 1;
    });
  }

  const lastRow = Math.max(r - 1, 1);
  return wrapWorksheetXml({
    dimensionRef: `A1:E${lastRow}`,
    colsXml:
      `<col min="1" max="1" width="6" customWidth="1"/>` +
      `<col min="2" max="2" width="16" customWidth="1"/>` +
      `<col min="3" max="3" width="26" customWidth="1"/>` +
      `<col min="4" max="4" width="14" customWidth="1"/>` +
      `<col min="5" max="5" width="70" customWidth="1"/>`,
    rowsXml: rows.join(""),
    mergeRefs,
  });
}

function buildUniversityMemberDetailsSheet(
  groups: readonly UniversityGroup[]
): string {
  const rows: string[] = [];
  const mergeRefs: string[] = [];
  let r = 1;

  if (groups.length === 0) {
    rows.push(
      `<row r="1" ht="24" customHeight="1">` +
        textCell("A1", "No", S.HEADER) +
        textCell("B1", "Reg No", S.HEADER) +
        textCell("C1", "Team Name", S.HEADER) +
        textCell("D1", "Member Name", S.HEADER) +
        textCell("E1", "Email", S.HEADER) +
        textCell("F1", "Mobile", S.HEADER) +
        textCell("G1", "University ID", S.HEADER) +
        `</row>`
    );
  } else {
    groups.forEach((group, groupIdx) => {
      if (groupIdx > 0) {
        r += 2; // 2 blank rows between university groups
      }

      // Banner row merged A<r>:G<r>
      rows.push(
        `<row r="${r}" ht="26" customHeight="1">` +
          textCell(`A${r}`, group.universityName, S.BANNER) +
          emptyStyledCell(`B${r}`, S.BANNER_FILL) +
          emptyStyledCell(`C${r}`, S.BANNER_FILL) +
          emptyStyledCell(`D${r}`, S.BANNER_FILL) +
          emptyStyledCell(`E${r}`, S.BANNER_FILL) +
          emptyStyledCell(`F${r}`, S.BANNER_FILL) +
          emptyStyledCell(`G${r}`, S.BANNER_FILL) +
          `</row>`
      );
      mergeRefs.push(`A${r}:G${r}`);
      r += 1;

      // Table header row
      rows.push(
        `<row r="${r}" ht="22" customHeight="1">` +
          textCell(`A${r}`, "No", S.HEADER) +
          textCell(`B${r}`, "Reg No", S.HEADER) +
          textCell(`C${r}`, "Team Name", S.HEADER) +
          textCell(`D${r}`, "Member Name", S.HEADER) +
          textCell(`E${r}`, "Email", S.HEADER) +
          textCell(`F${r}`, "Mobile", S.HEADER) +
          textCell(`G${r}`, "University ID", S.HEADER) +
          `</row>`
      );
      r += 1;

      const dataStart = r;
      let seq = 1;
      for (const team of group.teams) {
        for (const member of team.members) {
          rows.push(
            `<row r="${r}" ht="20" customHeight="1">` +
              numCell(`A${r}`, seq, S.CELL_CENTER) +
              textCell(`B${r}`, team.teamCode, S.CELL_CENTER) +
              textCell(`C${r}`, team.teamName, S.CELL_LEFT) +
              textCell(`D${r}`, member.preferredName, S.CELL_LEFT) +
              textCell(`E${r}`, member.personalEmail, S.CELL_LEFT) +
              textCell(`F${r}`, member.whatsappNumber, S.CELL_TEXT_CENTER, {
                allowPhonePlus: true,
              }) +
              textCell(`G${r}`, member.campusId, S.CELL_TEXT_CENTER) +
              `</row>`
          );
          seq += 1;
          r += 1;
        }
      }
      const dataEnd = r - 1;
      const membersLabel = `${group.totalMembers} members`;

      rows.push(
        `<row r="${r}" ht="21" customHeight="1">` +
          emptyStyledCell(`A${r}`, S.TOTAL_LABEL) +
          emptyStyledCell(`B${r}`, S.TOTAL_LABEL) +
          textCell(`C${r}`, "Total", S.TOTAL_LABEL) +
          formulaStrCell(
            `D${r}`,
            `COUNTA(D${dataStart}:D${dataEnd})&" members"`,
            membersLabel,
            S.TOTAL_LABEL
          ) +
          emptyStyledCell(`E${r}`, S.TOTAL_LABEL) +
          emptyStyledCell(`F${r}`, S.TOTAL_LABEL) +
          emptyStyledCell(`G${r}`, S.TOTAL_LABEL) +
          `</row>`
      );
      r += 1;
    });
  }

  const lastRow = Math.max(r - 1, 1);
  return wrapWorksheetXml({
    dimensionRef: `A1:G${lastRow}`,
    colsXml:
      `<col min="1" max="1" width="6" customWidth="1"/>` +
      `<col min="2" max="2" width="16" customWidth="1"/>` +
      `<col min="3" max="3" width="24" customWidth="1"/>` +
      `<col min="4" max="4" width="34" customWidth="1"/>` +
      `<col min="5" max="5" width="38" customWidth="1"/>` +
      `<col min="6" max="7" width="18" customWidth="1"/>`,
    rowsXml: rows.join(""),
    mergeRefs,
  });
}

export class XlsxWorkbookBuilder {
  public static buildRegistrationSummary(
    teams: readonly ExportTeamRecord[],
    generatedAtIso: string = new Date().toISOString()
  ): Buffer {
    const groups = groupTeamsByUniversity(teams);
    const teamsSheet = buildTeamsSheet(teams);
    const uniWiseXml = buildUniversityWiseSheet(groups, teamsSheet.lastRow);
    const uniTablesXml = buildUniversityTablesSheet(groups);
    const uniMembersXml = buildUniversityMemberDetailsSheet(groups);

    const safeFilterRef = `Teams!$A$1:$${colLetter(5)}$${teamsSheet.lastRow}`;

    const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet3.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet4.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
  <Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>`;

    const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>`;

    const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <workbookPr/>
  <bookViews>
    <workbookView activeTab="0"/>
  </bookViews>
  <sheets>
    <sheet name="University Wise" sheetId="1" r:id="rId1"/>
    <sheet name="Teams" sheetId="2" r:id="rId2"/>
    <sheet name="University Tables" sheetId="3" r:id="rId3"/>
    <sheet name="University Member Details" sheetId="4" r:id="rId4"/>
  </sheets>
  <definedNames>
    <definedName name="_xlnm._FilterDatabase" localSheetId="1" hidden="1">${safeFilterRef}</definedName>
  </definedNames>
  <calcPr fullCalcOnLoad="1"/>
</workbook>`;

    const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet3.xml"/>
  <Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet4.xml"/>
  <Relationship Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

    const coreXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <dc:title>InspiHER{Tech} V5.0 - Registration Summary</dc:title>
  <dc:creator>InspiHER{Tech} V5.0 Platform</dc:creator>
  <dcterms:created xsi:type="dcterms:W3CDTF">${escapeXml(generatedAtIso)}</dcterms:created>
  <dcterms:modified xsi:type="dcterms:W3CDTF">${escapeXml(generatedAtIso)}</dcterms:modified>
</cp:coreProperties>`;

    const appXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">
  <Application>InspiHER{Tech} V5.0 Export Engine</Application>
</Properties>`;

    return buildZipBuffer([
      { name: "[Content_Types].xml", data: Buffer.from(contentTypesXml, "utf8") },
      { name: "_rels/.rels", data: Buffer.from(rootRelsXml, "utf8") },
      { name: "xl/workbook.xml", data: Buffer.from(workbookXml, "utf8") },
      { name: "xl/_rels/workbook.xml.rels", data: Buffer.from(workbookRelsXml, "utf8") },
      { name: "xl/styles.xml", data: Buffer.from(STYLES_XML, "utf8") },
      { name: "xl/worksheets/sheet1.xml", data: Buffer.from(uniWiseXml, "utf8") },
      { name: "xl/worksheets/sheet2.xml", data: Buffer.from(teamsSheet.xml, "utf8") },
      { name: "xl/worksheets/sheet3.xml", data: Buffer.from(uniTablesXml, "utf8") },
      { name: "xl/worksheets/sheet4.xml", data: Buffer.from(uniMembersXml, "utf8") },
      { name: "docProps/core.xml", data: Buffer.from(coreXml, "utf8") },
      { name: "docProps/app.xml", data: Buffer.from(appXml, "utf8") },
    ]);
  }
}
