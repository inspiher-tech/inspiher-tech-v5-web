import type { RegistrationMemberRole } from "./registration";

export type CheckinSource =
  | "qr_url"
  | "qr_camera"
  | "qr_legacy"
  | "manual_code"
  | "manual_button";

export type CheckinOutcomeStatus =
  | "VERIFIED_MEMBER"
  | "CHECKED_IN_NOW"
  | "ALREADY_CHECKED_IN"
  | "TEAM_ROSTER"
  | "INVALID_PASS"
  | "NOT_FOUND";

export interface CheckinOperatorSession {
  readonly sub: string;
  readonly name: string;
  readonly iat: number;
  readonly exp: number;
  readonly jti: string;
}

export interface CheckinStats {
  readonly totalRegisteredMembers: number;
  readonly totalCheckedIn: number;
}

export interface RecentScanItem {
  readonly id: string;
  readonly memberCode: string;
  readonly teamCode: string;
  readonly operatorUsername: string;
  readonly operatorDisplayName: string;
  readonly status: "CHECKED_IN_NOW" | "ALREADY_CHECKED_IN" | "INVALID_PASS";
  readonly source: CheckinSource;
  readonly scannedAtIso: string;
}

export interface CheckedInAttendeeDetails {
  readonly memberCode: string;
  readonly memberOrder: 1 | 2 | 3;
  readonly role: RegistrationMemberRole;
  readonly roleLabel: string;
  readonly preferredName: string;
  readonly campusId: string;
  readonly teamCode: string;
  readonly teamName: string;
  readonly universityName: string;
  readonly teamSize: number;
  readonly checkedInAtIso: string;
  readonly checkedInByUsername: string | null;
  readonly checkedInByName: string;
}

export interface CheckinLookupMember {
  readonly memberCode: string;
  readonly memberOrder: 1 | 2 | 3;
  readonly role: RegistrationMemberRole;
  readonly roleLabel: string;
  readonly preferredName: string;
  readonly campusId: string;
  readonly checkedIn: boolean;
  readonly checkedInAtIso: string | null;
}

export interface CheckinLookupTeam {
  readonly teamCode: string;
  readonly teamName: string;
  readonly universityName: string;
  readonly teamSize: number;
  readonly members: readonly CheckinLookupMember[];
}

export interface OperatorActivityItem {
  readonly id: string;
  readonly memberCode: string;
  readonly memberName: string;
  readonly roleLabel: string;
  readonly teamCode: string;
  readonly teamName: string;
  readonly source: CheckinSource;
  readonly scannedAtIso: string;
}

export interface BatchCheckinMemberResult {
  readonly memberCode: string;
  readonly status: "CHECKED_IN_NOW" | "ALREADY_CHECKED_IN" | "NOT_FOUND";
  readonly preferredName?: string;
  readonly roleLabel?: string;
  readonly checkedInAtIso?: string;
}

export interface CheckinApiResponse {
  readonly ok: boolean;
  readonly status: CheckinOutcomeStatus;
  readonly message: string;
  readonly attendee?: CheckedInAttendeeDetails;
  readonly team?: CheckinLookupTeam;
  readonly batchResults?: readonly BatchCheckinMemberResult[];
  readonly stats?: CheckinStats;
  readonly recentScans?: readonly RecentScanItem[];
  readonly myActivity?: readonly OperatorActivityItem[];
}

export interface CheckinOverviewResponse {
  readonly ok: true;
  readonly stats?: CheckinStats;
  readonly recentScans?: readonly RecentScanItem[];
  readonly myActivity?: readonly OperatorActivityItem[];
  readonly lookupTeam?: CheckinLookupTeam | null;
  readonly lookupMatches?: readonly CheckinLookupTeam[];
}

