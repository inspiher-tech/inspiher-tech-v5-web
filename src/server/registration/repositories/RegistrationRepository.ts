import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { MEMBER_ROLE_LABELS } from "@/data/registration";
import {
  EXISTING_TEAM_DUPLICATE_CAMPUS_ID_MESSAGE,
  EXISTING_TEAM_DUPLICATE_EMAIL_MESSAGE,
  type NormalizedRegistrationData,
} from "@/lib/registrationValidation";
import { ServerEnvConfig } from "@/server/config/env";
import { normalizeCodePrefix } from "@/server/checkin/QrTokenService";
import type {
  AttendanceArrivalPreviewItem,
  AttendanceReportSummary,
  AttendanceUniversitySummaryItem,
  CheckedInAttendeeDetails,
  CheckinLookupMember,
  CheckinLookupTeam,
  CheckinSource,
  CheckinStats,
  ExportSummary,
  OperatorActivityItem,
  RecentScanItem,
} from "@/types/checkin";
import type {
  MemberEmailDeliveryStatus,
  RegistrationFieldErrors,
  RegistrationMemberRole,
  TeamEmailDeliveryStatus,
  TeamSize,
} from "@/types/registration";
import type { NormalizedMemberInput } from "@/lib/registrationValidation";
import { ConfigurationError, ConflictError } from "../errors";

export interface MemberEmailStatusUpdate {
  readonly memberCode: string;
  readonly status: MemberEmailDeliveryStatus;
  readonly sentAtIso: string | null;
}

export interface MemberPassResendContext {
  readonly teamId: string;
  readonly teamCode: string;
  readonly memberCode: string;
  readonly targetMember: NormalizedMemberInput;
  readonly registration: NormalizedRegistrationData;
}

interface ResendTeamRow {
  readonly id: string;
  readonly team_code: string;
  readonly team_name: string;
  readonly team_name_normalized: string;
  readonly team_size: TeamSize;
  readonly university_selection: string;
  readonly university_name: string;
  readonly university_name_normalized: string;
}

interface ResendMemberRow {
  readonly role: RegistrationMemberRole;
  readonly member_order: 1 | 2 | 3;
  readonly member_code: string;
  readonly preferred_name: string;
  readonly personal_email: string;
  readonly whatsapp_number: string;
  readonly campus_id: string;
  readonly campus_id_normalized: string;
}

function isMissingColumnError(code: string | undefined): boolean {
  return code === "42703" || code === "PGRST204";
}

export interface PersistedMemberTicket {
  readonly role: RegistrationMemberRole;
  readonly memberOrder: 1 | 2 | 3;
  readonly memberCode: string;
  readonly qrPayload: string;
}

export interface PersistedTeamRecord {
  readonly id: string;
  readonly teamCode: string;
  readonly createdAtIso: string;
  readonly qrPayload: string;
  readonly members: readonly PersistedMemberTicket[];
}

interface ConflictMemberRow {
  readonly personal_email: string;
  readonly campus_id_normalized: string;
}

export interface VerifiedMemberLookupResult {
  readonly checkedIn: boolean;
  readonly attendee: CheckedInAttendeeDetails;
}

export type PerformCheckinDbResult =
  | {
      readonly status: "CHECKED_IN_NOW" | "ALREADY_CHECKED_IN";
      readonly attendee: CheckedInAttendeeDetails;
    }
  | {
      readonly status: "NOT_FOUND";
      readonly memberCode: string;
    };

interface PerformCheckinRpcRow {
  readonly status: "CHECKED_IN_NOW" | "ALREADY_CHECKED_IN" | "NOT_FOUND";
  readonly member_code: string;
  readonly member_order?: 1 | 2 | 3;
  readonly role?: RegistrationMemberRole;
  readonly preferred_name?: string;
  readonly campus_id?: string;
  readonly team_code?: string;
  readonly team_name?: string;
  readonly university_name?: string;
  readonly team_size?: number;
  readonly checked_in_at?: string;
  readonly checked_in_by_username?: string | null;
  readonly checked_in_by_name?: string | null;
}

interface AuditLogRow {
  readonly id: string;
  readonly member_code: string;
  readonly team_code: string;
  readonly operator_username: string;
  readonly operator_display_name: string;
  readonly status: "CHECKED_IN_NOW" | "ALREADY_CHECKED_IN" | "INVALID_PASS";
  readonly source: CheckinSource;
  readonly scanned_at: string;
}

interface LookupTeamRow {
  readonly id: string;
  readonly team_code: string;
  readonly team_name: string;
  readonly university_name: string;
  readonly team_size: number;
}

interface LookupMemberRow {
  readonly team_id: string;
  readonly member_code: string;
  readonly member_order: 1 | 2 | 3;
  readonly role: RegistrationMemberRole;
  readonly preferred_name: string;
  readonly personal_email: string;
  readonly campus_id: string;
  readonly checked_in: boolean;
  readonly checked_in_at: string | null;
}

export interface ExportAttendanceMemberRecord {
  readonly memberCode: string;
  readonly memberOrder: 1 | 2 | 3;
  readonly role: RegistrationMemberRole;
  readonly roleLabel: string;
  readonly preferredName: string;
  readonly personalEmail: string;
  readonly whatsappNumber: string;
  readonly campusId: string;
  readonly checkedIn: boolean;
  readonly checkedInAtIso: string | null;
  readonly checkedInByName: string;
  readonly checkinSource: CheckinSource | null;
}

export interface ExportAttendanceTeamRecord {
  readonly teamCode: string;
  readonly teamName: string;
  readonly universityName: string;
  readonly teamSize: number;
  readonly members: readonly ExportAttendanceMemberRecord[];
}

export interface ExportAttendanceArrivalRecord {
  readonly order: number;
  readonly memberCode: string;
  readonly teamCode: string;
  readonly teamName: string;
  readonly universityName: string;
  readonly memberName: string;
  readonly roleLabel: string;
  readonly campusId: string;
  readonly whatsappNumber: string;
  readonly checkedInAtIso: string;
  readonly operatorDisplayName: string;
  readonly source: CheckinSource | null;
}

export interface ExportAttendanceDataset {
  readonly teams: readonly ExportAttendanceTeamRecord[];
  readonly arrivals: readonly ExportAttendanceArrivalRecord[];
}

export interface ExportMemberRow {
  readonly memberCode: string;
  readonly memberOrder: 1 | 2 | 3;
  readonly role: RegistrationMemberRole;
  readonly preferredName: string;
  readonly personalEmail: string;
  readonly whatsappNumber: string;
  readonly campusId: string;
  readonly checkedIn: boolean;
}

export interface ExportTeamRecord {
  readonly teamCode: string;
  readonly teamName: string;
  readonly universityName: string;
  readonly teamSize: number;
  readonly createdAtIso: string;
  readonly members: readonly ExportMemberRow[];
}

interface ExportTeamDbRow {
  readonly id: string;
  readonly team_code: string;
  readonly team_name: string;
  readonly university_name: string;
  readonly team_size: number;
  readonly created_at: string;
}

interface ExportMemberDbRow {
  readonly team_id: string;
  readonly member_code: string;
  readonly member_order: 1 | 2 | 3;
  readonly role: RegistrationMemberRole;
  readonly preferred_name: string;
  readonly personal_email: string;
  readonly whatsapp_number: string;
  readonly campus_id: string;
  readonly checked_in: boolean;
}

interface AtomicTxResponse {
  readonly team_id: string;
  readonly team_code: string;
  readonly created_at: string;
  readonly qr_payload: string;
  readonly members: ReadonlyArray<{
    readonly role: RegistrationMemberRole;
    readonly member_order: 1 | 2 | 3;
    readonly member_code: string;
    readonly qr_payload: string;
  }>;
}

export class RegistrationRepository {
  private client: SupabaseClient | null = null;

  private getClient(): SupabaseClient {
    if (this.client) {
      return this.client;
    }

    const config = ServerEnvConfig.getSupabaseConfig();
    if (!config) {
      throw new ConfigurationError(
        "Database storage is not configured. Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY on the server."
      );
    }

    this.client = createClient(config.url, config.serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
    return this.client;
  }

  public isConfigured(): boolean {
    return ServerEnvConfig.getSupabaseConfig() !== null;
  }

  public async isEmailRegistered(normalizedEmail: string): Promise<boolean> {
    const supabase = this.getClient();
    const { data, error } = await supabase
      .from("team_members")
      .select("id")
      .eq("personal_email", normalizedEmail)
      .limit(1);

    if (error) {
      throw new Error(
        `Supabase email availability query failed: ${error.code ?? "unknown"}`
      );
    }

    return Array.isArray(data) && data.length > 0;
  }

  public async assertNoConflicts(
    input: NormalizedRegistrationData
  ): Promise<void> {
    const supabase = this.getClient();
    const fieldErrors: RegistrationFieldErrors = {};

    const { data: existingTeams, error: teamLookupError } = await supabase
      .from("teams")
      .select("id")
      .eq("team_name_normalized", input.teamNameNormalized)
      .limit(1);

    if (teamLookupError) {
      throw new Error(
        `Supabase team_name conflict check failed: ${teamLookupError.code ?? "unknown"}`
      );
    }

    if (Array.isArray(existingTeams) && existingTeams.length > 0) {
      fieldErrors.teamName =
        "This team name is already registered. Choose a distinct team name.";
    }

    const emails = input.members.map((member) => member.personalEmail);
    const { data: existingEmails, error: emailLookupError } = await supabase
      .from("team_members")
      .select("personal_email, campus_id_normalized")
      .in("personal_email", emails);

    if (emailLookupError) {
      throw new Error(
        `Supabase email conflict check failed: ${emailLookupError.code ?? "unknown"}`
      );
    }

    if (Array.isArray(existingEmails)) {
      const takenEmails = new Set(
        (existingEmails as ConflictMemberRow[]).map((row) =>
          row.personal_email.toLowerCase()
        )
      );
      for (const member of input.members) {
        if (takenEmails.has(member.personalEmail)) {
          fieldErrors[`members.${member.role}.personalEmail`] =
            EXISTING_TEAM_DUPLICATE_EMAIL_MESSAGE;
        }
      }
    }

    const campusIds = input.members.map((member) => member.campusIdNormalized);
    const { data: existingCampusIds, error: campusLookupError } = await supabase
      .from("team_members")
      .select("personal_email, campus_id_normalized")
      .eq("university_name_normalized", input.universityNameNormalized)
      .in("campus_id_normalized", campusIds);

    if (campusLookupError) {
      throw new Error(
        `Supabase campus ID conflict check failed: ${campusLookupError.code ?? "unknown"}`
      );
    }

    if (Array.isArray(existingCampusIds)) {
      const takenIds = new Set(
        (existingCampusIds as ConflictMemberRow[]).map((row) =>
          row.campus_id_normalized.toUpperCase()
        )
      );
      for (const member of input.members) {
        if (takenIds.has(member.campusIdNormalized)) {
          fieldErrors[`members.${member.role}.campusId`] =
            EXISTING_TEAM_DUPLICATE_CAMPUS_ID_MESSAGE;
        }
      }
    }

    if (Object.keys(fieldErrors).length > 0) {
      throw new ConflictError(
        "Some registration details are already registered.",
        fieldErrors
      );
    }
  }

  public async createRegistrationAtomic(options: {
    readonly input: NormalizedRegistrationData;
  }): Promise<PersistedTeamRecord> {
    const supabase = this.getClient();
    const { input } = options;
    const leader = input.members[0];
    if (!leader) {
      throw new Error("Team leader record is missing.");
    }

    const membersPayload = input.members.map((member) => ({
      role: member.role,
      member_order: member.memberOrder,
      preferred_name: member.preferredName,
      personal_email: member.personalEmail,
      whatsapp_number: member.whatsappNumber,
      campus_id: member.campusId,
    }));

    // Always pass null so team codes are strictly allocated from the monotonic Postgres sequence.
    const { data, error } = await supabase.rpc("create_team_registration_tx", {
      p_team_name: input.teamName,
      p_team_name_normalized: input.teamNameNormalized,
      p_team_size: input.teamSize,
      p_university_selection: input.universitySelection,
      p_university_name: input.universityName,
      p_university_name_normalized: input.universityNameNormalized,
      p_leader_email: leader.personalEmail,
      p_members: membersPayload,
      p_preferred_team_code: null,
    });

    if (error || !data) {
      if (error?.code === "23505") {
        // Resolve exact conflicting field(s) without leaking existing team/member PII
        await this.assertNoConflicts(input);

        const errText = `${error.message ?? ""} ${error.details ?? ""}`.toLowerCase();
        if (errText.includes("team_name_normalized")) {
          throw new ConflictError(
            "This team name is already registered. Choose a distinct team name.",
            {
              teamName:
                "This team name is already registered. Choose a distinct team name.",
            }
          );
        }
        if (errText.includes("personal_email")) {
          throw new ConflictError(EXISTING_TEAM_DUPLICATE_EMAIL_MESSAGE);
        }
        if (
          errText.includes("uq_university_campus_id") ||
          errText.includes("campus_id_normalized")
        ) {
          throw new ConflictError(EXISTING_TEAM_DUPLICATE_CAMPUS_ID_MESSAGE);
        }
        if (errText.includes("team_code") || errText.includes("member_code")) {
          throw new ConflictError(
            "Concurrent registration collision detected. Please submit again."
          );
        }
        throw new ConflictError(
          "Some registration details are already registered with another team."
        );
      }
      throw new Error(
        `Supabase atomic registration RPC failed: ${error?.code ?? "unknown"}`
      );
    }

    const row = data as AtomicTxResponse;
    return {
      id: row.team_id,
      teamCode: row.team_code,
      createdAtIso: row.created_at,
      qrPayload: row.qr_payload,
      members: row.members.map((member) => ({
        role: member.role,
        memberOrder: member.member_order,
        memberCode: member.member_code,
        qrPayload: member.qr_payload,
      })),
    };
  }

  public async updateEmailStatus(
    teamId: string,
    emailStatus: "sent" | "partial" | "failed"
  ): Promise<void> {
    try {
      const supabase = this.getClient();
      const { error } = await supabase
        .from("teams")
        .update({
          email_status: emailStatus,
          updated_at: new Date().toISOString(),
        })
        .eq("id", teamId);
      if (error) {
        console.warn("[registration] Failed updating email_status", {
          teamId,
          code: error.code,
        });
      }
    } catch (error) {
      console.warn("[registration] Unexpected email_status update error", {
        teamId,
        message: error instanceof Error ? error.message : "unknown",
      });
    }
  }

  public async updateEmailDeliveryStatuses(
    teamId: string,
    teamEmailStatus: "sent" | "partial" | "failed",
    memberUpdates: readonly MemberEmailStatusUpdate[]
  ): Promise<void> {
    await this.updateEmailStatus(teamId, teamEmailStatus);
    if (memberUpdates.length === 0) return;

    try {
      const supabase = this.getClient();
      for (const update of memberUpdates) {
        const patch: { email_status: MemberEmailDeliveryStatus; email_sent_at?: string | null } = {
          email_status: update.status,
        };
        if (update.status === "sent") {
          patch.email_sent_at = update.sentAtIso ?? new Date().toISOString();
        }
        const { error } = await supabase
          .from("team_members")
          .update(patch)
          .eq("team_id", teamId)
          .eq("member_code", update.memberCode);

        if (error) {
          if (isMissingColumnError(error.code)) {
            console.warn(
              "[registration] Per-member email_status columns not yet migrated; skipped member update",
              { teamId, code: error.code }
            );
            return;
          }
          console.warn("[registration] Failed updating member email_status", {
            teamId,
            memberCode: update.memberCode,
            code: error.code,
          });
        }
      }
    } catch (error) {
      console.warn("[registration] Unexpected member email_status update error", {
        teamId,
        message: error instanceof Error ? error.message : "unknown",
      });
    }
  }

  public async getMemberPassContextByCode(
    memberCode: string
  ): Promise<MemberPassResendContext | null> {
    const supabase = this.getClient();
    const upperCode = memberCode.trim().toUpperCase();

    const { data: targetRows, error: targetErr } = await supabase
      .from("team_members")
      .select("team_id, member_code")
      .eq("member_code", upperCode)
      .limit(1);

    if (targetErr) {
      throw new Error(
        `Supabase member resend lookup failed: ${targetErr.code ?? "unknown"}`
      );
    }

    const teamId = (
      (targetRows ?? []) as Array<{ readonly team_id: string }>
    )[0]?.team_id;
    if (!teamId) {
      return null;
    }

    const [teamRes, membersRes] = await Promise.all([
      supabase
        .from("teams")
        .select(
          "id, team_code, team_name, team_name_normalized, team_size, university_selection, university_name, university_name_normalized"
        )
        .eq("id", teamId)
        .limit(1),
      supabase
        .from("team_members")
        .select(
          "role, member_order, member_code, preferred_name, personal_email, whatsapp_number, campus_id, campus_id_normalized"
        )
        .eq("team_id", teamId)
        .order("member_order", { ascending: true }),
    ]);

    if (teamRes.error || membersRes.error) {
      throw new Error("Supabase resend context lookup failed.");
    }

    const team = ((teamRes.data ?? []) as ResendTeamRow[])[0];
    const memberRows = (membersRes.data ?? []) as ResendMemberRow[];
    if (!team || memberRows.length === 0) {
      return null;
    }

    const members: NormalizedMemberInput[] = memberRows.map((row) => ({
      role: row.role,
      roleLabel: MEMBER_ROLE_LABELS[row.role],
      memberOrder: row.member_order,
      preferredName: row.preferred_name,
      personalEmail: row.personal_email,
      whatsappNumber: row.whatsapp_number,
      campusId: row.campus_id,
      campusIdNormalized: row.campus_id_normalized,
    }));

    const targetRow = memberRows.find((r) => r.member_code === upperCode);
    const targetMember = targetRow
      ? members.find((m) => m.role === targetRow.role)
      : undefined;
    if (!targetMember) {
      return null;
    }

    return {
      teamId: team.id,
      teamCode: team.team_code,
      memberCode: upperCode,
      targetMember,
      registration: {
        teamName: team.team_name,
        teamNameNormalized: team.team_name_normalized,
        teamSize: team.team_size,
        universitySelection: team.university_selection,
        customUniversityName:
          team.university_selection === "Other" ? team.university_name : "",
        universityName: team.university_name,
        universityNameNormalized: team.university_name_normalized,
        members,
      },
    };
  }

  public async recordMemberResendOutcome(options: {
    readonly teamId: string;
    readonly memberCode: string;
    readonly status: "sent" | "failed";
    readonly sentAtIso: string | null;
  }): Promise<TeamEmailDeliveryStatus> {
    const supabase = this.getClient();
    const patch: { email_status: "sent" | "failed"; email_sent_at?: string | null } = {
      email_status: options.status,
    };
    if (options.status === "sent") {
      patch.email_sent_at = options.sentAtIso ?? new Date().toISOString();
    }

    const { error: memberErr } = await supabase
      .from("team_members")
      .update(patch)
      .eq("team_id", options.teamId)
      .eq("member_code", options.memberCode);

    if (memberErr) {
      if (isMissingColumnError(memberErr.code)) {
        console.warn(
          "[registration] Per-member email_status columns not yet migrated; updating team aggregate only",
          { teamId: options.teamId, code: memberErr.code }
        );
        await this.updateEmailStatus(options.teamId, options.status);
        return options.status;
      }
      console.warn("[registration] Failed updating resent member email_status", {
        teamId: options.teamId,
        memberCode: options.memberCode,
        code: memberErr.code,
      });
      await this.updateEmailStatus(options.teamId, options.status);
      return options.status;
    }

    const { data: siblingStatuses, error: siblingsErr } = await supabase
      .from("team_members")
      .select("email_status")
      .eq("team_id", options.teamId);

    if (siblingsErr || !Array.isArray(siblingStatuses) || siblingStatuses.length === 0) {
      await this.updateEmailStatus(options.teamId, options.status);
      return options.status;
    }

    const rows = siblingStatuses as Array<{ readonly email_status: string }>;
    const sentCount = rows.filter((r) => r.email_status === "sent").length;
    const aggregate: "sent" | "partial" | "failed" =
      sentCount === rows.length ? "sent" : sentCount > 0 ? "partial" : "failed";

    await this.updateEmailStatus(options.teamId, aggregate);
    return aggregate;
  }

  public async performMemberCheckin(options: {
    readonly memberCode: string;
    readonly operatorUsername: string;
    readonly operatorDisplayName: string;
    readonly source: CheckinSource;
  }): Promise<PerformCheckinDbResult> {
    const supabase = this.getClient();
    const { data, error } = await supabase.rpc("perform_member_checkin", {
      p_member_code: options.memberCode,
      p_operator_username: options.operatorUsername,
      p_operator_display_name: options.operatorDisplayName,
      p_source: options.source,
    });

    if (error || !data) {
      throw new Error(
        `Supabase check-in RPC failed: ${error?.code ?? "unknown"}`
      );
    }

    const row = data as PerformCheckinRpcRow;
    if (row.status === "NOT_FOUND") {
      return {
        status: "NOT_FOUND",
        memberCode: row.member_code,
      };
    }

    const role = row.role ?? "leader";
    return {
      status: row.status,
      attendee: {
        memberCode: row.member_code,
        memberOrder: row.member_order ?? 1,
        role,
        roleLabel: MEMBER_ROLE_LABELS[role],
        preferredName: row.preferred_name ?? "",
        campusId: row.campus_id ?? "",
        teamCode: row.team_code ?? "",
        teamName: row.team_name ?? "",
        universityName: row.university_name ?? "",
        teamSize: row.team_size ?? 2,
        checkedInAtIso: row.checked_in_at ?? new Date().toISOString(),
        checkedInByUsername:
          row.status === "CHECKED_IN_NOW"
            ? (row.checked_in_by_username ?? options.operatorUsername)
            : (row.checked_in_by_username ?? null),
        checkedInByName:
          row.status === "CHECKED_IN_NOW"
            ? (row.checked_in_by_name ?? options.operatorDisplayName)
            : (row.checked_in_by_name ?? "Previous Desk Operator"),
      },
    };
  }

  public async logInvalidCheckinAttempt(options: {
    readonly memberCode: string;
    readonly operatorUsername: string;
    readonly operatorDisplayName: string;
    readonly source: CheckinSource;
  }): Promise<void> {
    try {
      const supabase = this.getClient();
      await supabase.from("checkin_audit_logs").insert({
        member_code: options.memberCode.slice(0, 64),
        team_code: "INVALID",
        operator_username: options.operatorUsername,
        operator_display_name: options.operatorDisplayName,
        status: "INVALID_PASS",
        source: options.source,
      });
    } catch (error) {
      console.warn("[checkin] Failed to record invalid scan audit log", {
        message: error instanceof Error ? error.message : "unknown",
      });
    }
  }

  public async getCheckinOverview(): Promise<{
    readonly stats: CheckinStats;
    readonly recentScans: readonly RecentScanItem[];
  }> {
    const supabase = this.getClient();

    const [totalRes, checkedRes, logsRes] = await Promise.all([
      supabase
        .from("team_members")
        .select("id", { count: "exact", head: true }),
      supabase
        .from("team_members")
        .select("id", { count: "exact", head: true })
        .eq("checked_in", true),
      supabase
        .from("checkin_audit_logs")
        .select(
          "id, member_code, team_code, operator_username, operator_display_name, status, source, scanned_at"
        )
        .order("scanned_at", { ascending: false })
        .limit(5),
    ]);

    if (totalRes.error || checkedRes.error || logsRes.error) {
      throw new Error("Supabase check-in overview query failed.");
    }

    const recentScans: RecentScanItem[] = (
      (logsRes.data ?? []) as AuditLogRow[]
    ).map((row) => ({
      id: row.id,
      memberCode: row.member_code,
      teamCode: row.team_code,
      operatorUsername: row.operator_username,
      operatorDisplayName: row.operator_display_name,
      status: row.status,
      source: row.source,
      scannedAtIso: row.scanned_at,
    }));

    return {
      stats: {
        totalRegisteredMembers: totalRes.count ?? 0,
        totalCheckedIn: checkedRes.count ?? 0,
      },
      recentScans,
    };
  }

  public async getOperatorActivity(
    operatorUsername: string,
    limit = 50
  ): Promise<OperatorActivityItem[]> {
    const cleanOperator = operatorUsername.trim().toLowerCase();
    if (!cleanOperator) return [];

    const supabase = this.getClient();
    const { data: logData, error: logError } = await supabase
      .from("checkin_audit_logs")
      .select("id, member_code, team_code, source, scanned_at")
      .eq("operator_username", cleanOperator)
      .eq("status", "CHECKED_IN_NOW")
      .order("scanned_at", { ascending: false })
      .limit(limit);

    if (logError) {
      throw new Error(
        `Supabase operator activity query failed: ${logError.code ?? "unknown"}`
      );
    }

    const logs = (logData ?? []) as Array<{
      readonly id: string;
      readonly member_code: string;
      readonly team_code: string;
      readonly source: CheckinSource;
      readonly scanned_at: string;
    }>;

    if (logs.length === 0) {
      return [];
    }

    const memberCodes = Array.from(new Set(logs.map((l) => l.member_code)));
    const teamCodes = Array.from(new Set(logs.map((l) => l.team_code)));

    const [membersRes, teamsRes] = await Promise.all([
      supabase
        .from("team_members")
        .select("member_code, preferred_name, role")
        .in("member_code", memberCodes),
      supabase
        .from("teams")
        .select("team_code, team_name")
        .in("team_code", teamCodes),
    ]);

    if (membersRes.error || teamsRes.error) {
      throw new Error("Supabase operator activity hydration query failed.");
    }

    const memberMap = new Map<
      string,
      { readonly preferredName: string; readonly roleLabel: string }
    >();
    for (const row of (membersRes.data ?? []) as Array<{
      readonly member_code: string;
      readonly preferred_name: string;
      readonly role: RegistrationMemberRole;
    }>) {
      memberMap.set(row.member_code, {
        preferredName: row.preferred_name,
        roleLabel: MEMBER_ROLE_LABELS[row.role] ?? row.role,
      });
    }

    const teamMap = new Map<string, string>();
    for (const row of (teamsRes.data ?? []) as Array<{
      readonly team_code: string;
      readonly team_name: string;
    }>) {
      teamMap.set(row.team_code, row.team_name);
    }

    return logs.map((log) => {
      const memberInfo = memberMap.get(log.member_code);
      return {
        id: log.id,
        memberCode: log.member_code,
        memberName: memberInfo?.preferredName ?? log.member_code,
        roleLabel: memberInfo?.roleLabel ?? "Participant",
        teamCode: log.team_code,
        teamName: teamMap.get(log.team_code) ?? log.team_code,
        source: log.source,
        scannedAtIso: log.scanned_at,
      };
    });
  }

  public async getRecentConfirmedActivity(
    limit = 100
  ): Promise<OperatorActivityItem[]> {
    const supabase = this.getClient();
    const { data: logData, error: logError } = await supabase
      .from("checkin_audit_logs")
      .select(
        "id, member_code, team_code, operator_display_name, source, scanned_at"
      )
      .eq("status", "CHECKED_IN_NOW")
      .order("scanned_at", { ascending: false })
      .limit(limit);

    if (logError) {
      throw new Error(
        `Supabase global activity query failed: ${logError.code ?? "unknown"}`
      );
    }

    const logs = (logData ?? []) as Array<{
      readonly id: string;
      readonly member_code: string;
      readonly team_code: string;
      readonly operator_display_name: string;
      readonly source: CheckinSource;
      readonly scanned_at: string;
    }>;

    if (logs.length === 0) {
      return [];
    }

    const memberCodes = Array.from(new Set(logs.map((l) => l.member_code)));
    const teamCodes = Array.from(new Set(logs.map((l) => l.team_code)));

    const [membersRes, teamsRes] = await Promise.all([
      supabase
        .from("team_members")
        .select("member_code, preferred_name, role")
        .in("member_code", memberCodes),
      supabase
        .from("teams")
        .select("team_code, team_name")
        .in("team_code", teamCodes),
    ]);

    if (membersRes.error || teamsRes.error) {
      throw new Error("Supabase global activity hydration query failed.");
    }

    const memberMap = new Map<
      string,
      { readonly preferredName: string; readonly roleLabel: string }
    >();
    for (const row of (membersRes.data ?? []) as Array<{
      readonly member_code: string;
      readonly preferred_name: string;
      readonly role: RegistrationMemberRole;
    }>) {
      memberMap.set(row.member_code, {
        preferredName: row.preferred_name,
        roleLabel: MEMBER_ROLE_LABELS[row.role] ?? row.role,
      });
    }

    const teamMap = new Map<string, string>();
    for (const row of (teamsRes.data ?? []) as Array<{
      readonly team_code: string;
      readonly team_name: string;
    }>) {
      teamMap.set(row.team_code, row.team_name);
    }

    return logs.map((log) => {
      const memberInfo = memberMap.get(log.member_code);
      return {
        id: log.id,
        memberCode: log.member_code,
        memberName: memberInfo?.preferredName ?? log.member_code,
        roleLabel: memberInfo?.roleLabel ?? "Participant",
        teamCode: log.team_code,
        teamName: teamMap.get(log.team_code) ?? log.team_code,
        source: log.source,
        scannedAtIso: log.scanned_at,
        operatorDisplayName: log.operator_display_name,
      };
    });
  }

  public async getAllRegistrationsForExport(): Promise<ExportTeamRecord[]> {
    const supabase = this.getClient();
    const [teamsRes, membersRes] = await Promise.all([
      supabase
        .from("teams")
        .select(
          "id, team_code, team_name, university_name, team_size, created_at"
        )
        .order("team_code", { ascending: true }),
      supabase
        .from("team_members")
        .select(
          "team_id, member_code, member_order, role, preferred_name, personal_email, whatsapp_number, campus_id, checked_in"
        )
        .order("member_order", { ascending: true }),
    ]);

    if (teamsRes.error || membersRes.error) {
      throw new Error("Supabase registration export query failed.");
    }

    const membersByTeam = new Map<string, ExportMemberRow[]>();
    for (const m of (membersRes.data ?? []) as ExportMemberDbRow[]) {
      const list = membersByTeam.get(m.team_id) ?? [];
      list.push({
        memberCode: m.member_code,
        memberOrder: m.member_order,
        role: m.role,
        preferredName: m.preferred_name,
        personalEmail: m.personal_email,
        whatsappNumber: m.whatsapp_number,
        campusId: m.campus_id,
        checkedIn: Boolean(m.checked_in),
      });
      membersByTeam.set(m.team_id, list);
    }

    return ((teamsRes.data ?? []) as ExportTeamDbRow[]).map((t) => {
      const members = (membersByTeam.get(t.id) ?? []).sort(
        (a, b) => a.memberOrder - b.memberOrder
      );
      return {
        teamCode: t.team_code,
        teamName: t.team_name,
        universityName: t.university_name,
        teamSize: members.length > 0 ? members.length : t.team_size,
        createdAtIso: t.created_at,
        members,
      };
    });
  }

  public async getRegistrationExportSummary(): Promise<ExportSummary> {
    const teams = await this.getAllRegistrationsForExport();
    const uniMap = new Map<string, { teams: number; members: number }>();
    let totalMembers = 0;
    let totalCheckedIn = 0;

    for (const team of teams) {
      const uniKey = team.universityName.trim() || "Unspecified University";
      const existing = uniMap.get(uniKey) ?? { teams: 0, members: 0 };
      existing.teams += 1;
      existing.members += team.members.length;
      uniMap.set(uniKey, existing);
      totalMembers += team.members.length;
      for (const m of team.members) {
        if (m.checkedIn) totalCheckedIn += 1;
      }
    }

    const universities = Array.from(uniMap.entries())
      .map(([universityName, counts]) => ({
        universityName,
        teamCount: counts.teams,
        memberCount: counts.members,
      }))
      .sort((a, b) => {
        if (b.teamCount !== a.teamCount) return b.teamCount - a.teamCount;
        if (b.memberCount !== a.memberCount)
          return b.memberCount - a.memberCount;
        return a.universityName.localeCompare(b.universityName);
      });

    return {
      totalTeams: teams.length,
      totalMembers,
      universityCount: universities.length,
      totalCheckedIn,
      generatedAtIso: new Date().toISOString(),
      universities,
    };
  }

  public async getAttendanceExportData(): Promise<ExportAttendanceDataset> {
    const supabase = this.getClient();
    const [teamsRes, membersRes, logsRes] = await Promise.all([
      supabase
        .from("teams")
        .select("id, team_code, team_name, university_name, team_size")
        .order("team_code", { ascending: true }),
      supabase
        .from("team_members")
        .select(
          "team_id, member_code, member_order, role, preferred_name, personal_email, whatsapp_number, campus_id, checked_in, checked_in_at"
        )
        .order("member_order", { ascending: true }),
      supabase
        .from("checkin_audit_logs")
        .select("member_code, operator_display_name, source, scanned_at")
        .eq("status", "CHECKED_IN_NOW")
        .order("scanned_at", { ascending: true }),
    ]);

    if (teamsRes.error || membersRes.error || logsRes.error) {
      throw new Error("Supabase attendance export query failed.");
    }

    const firstLogByMember = new Map<
      string,
      {
        readonly operatorDisplayName: string;
        readonly source: CheckinSource;
        readonly scannedAtIso: string;
      }
    >();
    for (const log of (logsRes.data ?? []) as Array<{
      readonly member_code: string;
      readonly operator_display_name: string;
      readonly source: CheckinSource;
      readonly scanned_at: string;
    }>) {
      if (!firstLogByMember.has(log.member_code)) {
        firstLogByMember.set(log.member_code, {
          operatorDisplayName: log.operator_display_name,
          source: log.source,
          scannedAtIso: log.scanned_at,
        });
      }
    }

    const membersByTeam = new Map<string, ExportAttendanceMemberRecord[]>();
    const checkedInFlat: Array<{
      readonly member: ExportAttendanceMemberRecord;
      readonly teamCode: string;
      readonly teamName: string;
      readonly universityName: string;
      readonly timestampMs: number;
      readonly checkedInAtIso: string;
    }> = [];

    const teamRowMap = new Map<string, LookupTeamRow>();
    for (const t of (teamsRes.data ?? []) as LookupTeamRow[]) {
      teamRowMap.set(t.id, t);
    }

    for (const m of (membersRes.data ?? []) as Array<{
      readonly team_id: string;
      readonly member_code: string;
      readonly member_order: 1 | 2 | 3;
      readonly role: RegistrationMemberRole;
      readonly preferred_name: string;
      readonly personal_email: string;
      readonly whatsapp_number: string;
      readonly campus_id: string;
      readonly checked_in: boolean;
      readonly checked_in_at: string | null;
    }>) {
      const log = firstLogByMember.get(m.member_code);
      const effectiveCheckedInAt = m.checked_in
        ? (m.checked_in_at ?? log?.scannedAtIso ?? null)
        : null;
      const memberRec: ExportAttendanceMemberRecord = {
        memberCode: m.member_code,
        memberOrder: m.member_order,
        role: m.role,
        roleLabel: MEMBER_ROLE_LABELS[m.role] ?? m.role,
        preferredName: m.preferred_name,
        personalEmail: m.personal_email,
        whatsappNumber: m.whatsapp_number,
        campusId: m.campus_id,
        checkedIn: Boolean(m.checked_in),
        checkedInAtIso: effectiveCheckedInAt,
        checkedInByName: m.checked_in
          ? (log?.operatorDisplayName ?? "Desk Operator")
          : "",
        checkinSource: m.checked_in ? (log?.source ?? null) : null,
      };
      const list = membersByTeam.get(m.team_id) ?? [];
      list.push(memberRec);
      membersByTeam.set(m.team_id, list);

      if (m.checked_in && effectiveCheckedInAt) {
        const teamRow = teamRowMap.get(m.team_id);
        const parsedMs = Date.parse(effectiveCheckedInAt);
        checkedInFlat.push({
          member: memberRec,
          teamCode: teamRow?.team_code ?? m.member_code.split("#")[0] ?? "",
          teamName: teamRow?.team_name ?? "",
          universityName: teamRow?.university_name ?? "Unspecified University",
          timestampMs: Number.isFinite(parsedMs) ? parsedMs : 0,
          checkedInAtIso: effectiveCheckedInAt,
        });
      }
    }

    const teams: ExportAttendanceTeamRecord[] = (
      (teamsRes.data ?? []) as LookupTeamRow[]
    ).map((t) => {
      const members = (membersByTeam.get(t.id) ?? []).sort(
        (a, b) => a.memberOrder - b.memberOrder
      );
      return {
        teamCode: t.team_code,
        teamName: t.team_name,
        universityName: t.university_name,
        teamSize: members.length > 0 ? members.length : t.team_size,
        members,
      };
    });

    checkedInFlat.sort((a, b) => {
      if (a.timestampMs !== b.timestampMs) return a.timestampMs - b.timestampMs;
      return a.member.memberCode.localeCompare(b.member.memberCode);
    });

    const arrivals: ExportAttendanceArrivalRecord[] = checkedInFlat.map(
      (entry, idx) => ({
        order: idx + 1,
        memberCode: entry.member.memberCode,
        teamCode: entry.teamCode,
        teamName: entry.teamName,
        universityName: entry.universityName,
        memberName: entry.member.preferredName,
        roleLabel: entry.member.roleLabel,
        campusId: entry.member.campusId,
        whatsappNumber: entry.member.whatsappNumber,
        checkedInAtIso: entry.checkedInAtIso,
        operatorDisplayName: entry.member.checkedInByName,
        source: entry.member.checkinSource,
      })
    );

    return { teams, arrivals };
  }

  public async getAttendanceReportSummary(): Promise<AttendanceReportSummary> {
    const dataset = await this.getAttendanceExportData();
    const uniMap = new Map<
      string,
      {
        registeredTeams: number;
        checkedInTeams: number;
        registeredMembers: number;
        checkedInMembers: number;
      }
    >();

    let checkedInTeams = 0;
    let totalMembers = 0;
    let checkedInMembers = 0;

    for (const team of dataset.teams) {
      const key = team.universityName.trim() || "Unspecified University";
      const stats = uniMap.get(key) ?? {
        registeredTeams: 0,
        checkedInTeams: 0,
        registeredMembers: 0,
        checkedInMembers: 0,
      };
      stats.registeredTeams += 1;
      stats.registeredMembers += team.members.length;
      const teamChecked = team.members.filter((m) => m.checkedIn).length;
      stats.checkedInMembers += teamChecked;
      if (teamChecked > 0) {
        stats.checkedInTeams += 1;
        checkedInTeams += 1;
      }
      totalMembers += team.members.length;
      checkedInMembers += teamChecked;
      uniMap.set(key, stats);
    }

    const universities: AttendanceUniversitySummaryItem[] = Array.from(
      uniMap.entries()
    )
      .map(([universityName, s]) => ({
        universityName,
        registeredTeams: s.registeredTeams,
        checkedInTeams: s.checkedInTeams,
        registeredMembers: s.registeredMembers,
        checkedInMembers: s.checkedInMembers,
        pendingMembers: Math.max(0, s.registeredMembers - s.checkedInMembers),
        attendanceRatePct:
          s.registeredMembers > 0
            ? Math.round((s.checkedInMembers / s.registeredMembers) * 1000) / 10
            : 0,
      }))
      .sort((a, b) => {
        if (b.checkedInMembers !== a.checkedInMembers)
          return b.checkedInMembers - a.checkedInMembers;
        if (b.registeredMembers !== a.registeredMembers)
          return b.registeredMembers - a.registeredMembers;
        return a.universityName.localeCompare(b.universityName);
      });

    const recentArrivals: AttendanceArrivalPreviewItem[] = dataset.arrivals
      .slice(-15)
      .reverse()
      .map((a) => ({
        order: a.order,
        memberCode: a.memberCode,
        memberName: a.memberName,
        roleLabel: a.roleLabel,
        teamCode: a.teamCode,
        teamName: a.teamName,
        universityName: a.universityName,
        checkedInAtIso: a.checkedInAtIso,
        operatorDisplayName: a.operatorDisplayName,
      }));

    return {
      totalTeams: dataset.teams.length,
      checkedInTeams,
      totalMembers,
      checkedInMembers,
      pendingMembers: Math.max(0, totalMembers - checkedInMembers),
      attendanceRatePct:
        totalMembers > 0
          ? Math.round((checkedInMembers / totalMembers) * 1000) / 10
          : 0,
      universityCount: universities.length,
      universitiesPresent: universities.filter((u) => u.checkedInMembers > 0)
        .length,
      generatedAtIso: new Date().toISOString(),
      universities,
      recentArrivals,
    };
  }

  public async getLookupDirectory(limit = 500): Promise<{
    readonly teams: CheckinLookupTeam[];
    readonly truncated: boolean;
  }> {
    const supabase = this.getClient();
    const safeLimit = Math.max(10, Math.min(limit, 1000));
    const [teamsRes, membersRes] = await Promise.all([
      supabase
        .from("teams")
        .select("id, team_code, team_name, university_name, team_size")
        .order("team_code", { ascending: true })
        .limit(safeLimit + 1),
      supabase
        .from("team_members")
        .select(
          "team_id, member_code, member_order, role, preferred_name, personal_email, campus_id, checked_in, checked_in_at"
        )
        .order("member_order", { ascending: true }),
    ]);

    if (teamsRes.error || membersRes.error) {
      throw new Error("Supabase lookup directory query failed.");
    }

    const rawTeams = (teamsRes.data ?? []) as LookupTeamRow[];
    const truncated = rawTeams.length > safeLimit;
    const slicedTeams = truncated ? rawTeams.slice(0, safeLimit) : rawTeams;

    const membersByTeam = new Map<string, CheckinLookupMember[]>();
    for (const m of (membersRes.data ?? []) as LookupMemberRow[]) {
      const list = membersByTeam.get(m.team_id) ?? [];
      list.push({
        memberCode: m.member_code,
        memberOrder: m.member_order,
        role: m.role,
        roleLabel: MEMBER_ROLE_LABELS[m.role],
        preferredName: m.preferred_name,
        personalEmail: m.personal_email,
        campusId: m.campus_id,
        checkedIn: m.checked_in,
        checkedInAtIso: m.checked_in_at,
      });
      membersByTeam.set(m.team_id, list);
    }

    return {
      truncated,
      teams: slicedTeams.map((t) => ({
        teamCode: t.team_code,
        teamName: t.team_name,
        universityName: t.university_name,
        teamSize: t.team_size,
        members: membersByTeam.get(t.id) ?? [],
      })),
    };
  }

  public async lookupMemberByCode(
    rawMemberCode: string
  ): Promise<VerifiedMemberLookupResult | null> {
    const normalizedCode = normalizeCodePrefix(rawMemberCode);
    if (!/^INSPT-\d{4,}#[1-3]$/.test(normalizedCode)) {
      return null;
    }

    const supabase = this.getClient();
    const { data: memberData, error: memberError } = await supabase
      .from("team_members")
      .select(
        "team_id, member_code, member_order, role, preferred_name, campus_id, checked_in, checked_in_at"
      )
      .eq("member_code", normalizedCode)
      .limit(1);

    if (memberError) {
      throw new Error(
        `Supabase member lookup failed: ${memberError.code ?? "unknown"}`
      );
    }

    const memberRow = ((memberData ?? []) as LookupMemberRow[])[0];
    if (!memberRow) return null;

    const { data: teamData, error: teamError } = await supabase
      .from("teams")
      .select("id, team_code, team_name, university_name, team_size")
      .eq("id", memberRow.team_id)
      .limit(1);

    if (teamError) {
      throw new Error(
        `Supabase member team lookup failed: ${teamError.code ?? "unknown"}`
      );
    }

    const teamRow = ((teamData ?? []) as LookupTeamRow[])[0];
    if (!teamRow) return null;

    let checkedInByUsername: string | null = null;
    let checkedInByName = "";
    if (memberRow.checked_in) {
      const { data: logData } = await supabase
        .from("checkin_audit_logs")
        .select("operator_username, operator_display_name")
        .eq("member_code", memberRow.member_code)
        .eq("status", "CHECKED_IN_NOW")
        .order("scanned_at", { ascending: true })
        .limit(1);
      const opRow = (
        (logData ?? []) as Array<{
          readonly operator_username: string;
          readonly operator_display_name: string;
        }>
      )[0];
      checkedInByUsername = opRow?.operator_username ?? null;
      checkedInByName = opRow?.operator_display_name ?? "Previous Desk Operator";
    }

    return {
      checkedIn: memberRow.checked_in,
      attendee: {
        memberCode: memberRow.member_code,
        memberOrder: memberRow.member_order,
        role: memberRow.role,
        roleLabel: MEMBER_ROLE_LABELS[memberRow.role],
        preferredName: memberRow.preferred_name,
        campusId: memberRow.campus_id,
        teamCode: teamRow.team_code,
        teamName: teamRow.team_name,
        universityName: teamRow.university_name,
        teamSize: teamRow.team_size,
        checkedInAtIso: memberRow.checked_in_at ?? new Date().toISOString(),
        checkedInByUsername,
        checkedInByName,
      },
    };
  }

  public async lookupTeamByCode(
    rawTeamCode: string
  ): Promise<CheckinLookupTeam | null> {
    const normalized = normalizeCodePrefix(rawTeamCode);
    const teamCode = normalized.includes("#")
      ? (normalized.split("#")[0] ?? normalized)
      : normalized;
    if (!/^INSPT-\d{4,}$/.test(teamCode)) {
      return null;
    }

    const supabase = this.getClient();
    const { data: teamData, error: teamError } = await supabase
      .from("teams")
      .select("id, team_code, team_name, university_name, team_size")
      .eq("team_code", teamCode)
      .limit(1);

    if (teamError) {
      throw new Error(
        `Supabase team code lookup failed: ${teamError.code ?? "unknown"}`
      );
    }

    const teamRow = ((teamData ?? []) as LookupTeamRow[])[0];
    if (!teamRow) return null;

    const { data: memberData, error: memberError } = await supabase
      .from("team_members")
      .select(
        "team_id, member_code, member_order, role, preferred_name, personal_email, campus_id, checked_in, checked_in_at"
      )
      .eq("team_id", teamRow.id)
      .order("member_order", { ascending: true });

    if (memberError) {
      throw new Error(
        `Supabase team members lookup failed: ${memberError.code ?? "unknown"}`
      );
    }

    const members: CheckinLookupMember[] = (
      (memberData ?? []) as LookupMemberRow[]
    ).map((m) => ({
      memberCode: m.member_code,
      memberOrder: m.member_order,
      role: m.role,
      roleLabel: MEMBER_ROLE_LABELS[m.role],
      preferredName: m.preferred_name,
      personalEmail: m.personal_email,
      campusId: m.campus_id,
      checkedIn: m.checked_in,
      checkedInAtIso: m.checked_in_at,
    }));

    return {
      teamCode: teamRow.team_code,
      teamName: teamRow.team_name,
      universityName: teamRow.university_name,
      teamSize: teamRow.team_size,
      members,
    };
  }

  public async lookupTeamByQuery(
    rawQuery: string
  ): Promise<CheckinLookupTeam | null> {
    const matches = await this.lookupTeamsByQuery(rawQuery);
    return matches[0] ?? null;
  }

  public async lookupTeamsByQuery(
    rawQuery: string
  ): Promise<CheckinLookupTeam[]> {
    const clean = rawQuery
      .replace(/[\u0000-\u001F\u007F]/g, "")
      .trim()
      .slice(0, 80);
    if (!clean) return [];

    const supabase = this.getClient();
    const teamIds: string[] = [];
    const seen = new Set<string>();
    const pushTeamId = (id: string | undefined, limit = 8) => {
      if (id && !seen.has(id) && teamIds.length < limit) {
        seen.add(id);
        teamIds.push(id);
      }
    };

    const normalizedCode = normalizeCodePrefix(clean);
    const escapeLike = (val: string) =>
      val.replace(/[\\%_*,()]/g, (ch) => (ch === "%" || ch === "_" || ch === "\\" ? `\\${ch}` : " ")).replace(/\s+/g, " ").trim();

    if (/^\d{1,6}$/.test(clean)) {
      // Partial numeric team number (e.g. "0006" or "6") plus campus ID / email digits
      const paddedCode = `INSPT-${clean.padStart(4, "0")}`;
      const [exactRes, partialRes, campusRes, emailRes] = await Promise.all([
        supabase
          .from("teams")
          .select("id")
          .eq("team_code", paddedCode)
          .limit(1),
        supabase
          .from("teams")
          .select("id")
          .ilike("team_code", `%${clean}%`)
          .limit(10),
        supabase
          .from("team_members")
          .select("team_id")
          .ilike("campus_id", `%${clean}%`)
          .limit(8),
        supabase
          .from("team_members")
          .select("team_id")
          .ilike("personal_email", `%${clean}%`)
          .limit(8),
      ]);

      if (
        exactRes.error ||
        partialRes.error ||
        campusRes.error ||
        emailRes.error
      ) {
        throw new Error("Supabase numeric team code lookup failed.");
      }
      for (const row of (exactRes.data ?? []) as Array<{ readonly id: string }>) {
        pushTeamId(row.id, 12);
      }
      for (const row of (partialRes.data ?? []) as Array<{ readonly id: string }>) {
        pushTeamId(row.id, 12);
      }
      for (const row of (campusRes.data ?? []) as Array<{ readonly team_id: string }>) {
        pushTeamId(row.team_id, 12);
      }
      for (const row of (emailRes.data ?? []) as Array<{ readonly team_id: string }>) {
        pushTeamId(row.team_id, 12);
      }
    } else if (/^INSPT-\d{4,}(?:#[1-3])?$/.test(normalizedCode)) {
      // Full team code or pass code (also supports INPT-0005 / INPT-0005#1 alias)
      const teamCode = normalizedCode.includes("#")
        ? (normalizedCode.split("#")[0] ?? normalizedCode)
        : normalizedCode;
      const { data: teamData, error: teamError } = await supabase
        .from("teams")
        .select("id")
        .eq("team_code", teamCode)
        .limit(1);

      if (teamError) {
        throw new Error(
          `Supabase team lookup failed: ${teamError.code ?? "unknown"}`
        );
      }
      pushTeamId(((teamData ?? []) as Array<{ readonly id: string }>)[0]?.id, 12);
    } else if (clean.includes("@")) {
      // Partial OR full email lookup (preserves "@", ".", "+", "-")
      const safeEmailNeedle = escapeLike(clean.toLowerCase());
      if (safeEmailNeedle.length < 2) return [];
      const { data: memberMatch, error: emailError } = await supabase
        .from("team_members")
        .select("team_id")
        .ilike("personal_email", `%${safeEmailNeedle}%`)
        .limit(12);

      if (emailError) {
        throw new Error(
          `Supabase email lookup failed: ${emailError.code ?? "unknown"}`
        );
      }
      for (const row of (memberMatch ?? []) as Array<{ readonly team_id: string }>) {
        pushTeamId(row.team_id, 12);
      }
    } else {
      if (clean.length < 2) return [];
      const safeNeedle = escapeLike(clean);
      if (safeNeedle.length < 2) return [];

      const runTextSearch = async (needle: string) => {
        const pattern = `%${needle}%`;
        const [memberNameRes, memberEmailRes, teamRes, campusRes, codeRes] =
          await Promise.all([
            supabase
              .from("team_members")
              .select("team_id")
              .ilike("preferred_name", pattern)
              .limit(12),
            supabase
              .from("team_members")
              .select("team_id")
              .ilike("personal_email", pattern)
              .limit(12),
            supabase
              .from("teams")
              .select("id")
              .ilike("team_name", pattern)
              .limit(10),
            supabase
              .from("team_members")
              .select("team_id")
              .ilike("campus_id", pattern)
              .limit(10),
            supabase
              .from("teams")
              .select("id")
              .ilike("team_code", pattern)
              .limit(8),
          ]);

        if (
          memberNameRes.error ||
          memberEmailRes.error ||
          teamRes.error ||
          campusRes.error ||
          codeRes.error
        ) {
          throw new Error("Supabase text lookup failed.");
        }

        for (const row of (memberNameRes.data ?? []) as Array<{ readonly team_id: string }>) {
          pushTeamId(row.team_id, 12);
        }
        for (const row of (memberEmailRes.data ?? []) as Array<{ readonly team_id: string }>) {
          pushTeamId(row.team_id, 12);
        }
        for (const row of (teamRes.data ?? []) as Array<{ readonly id: string }>) {
          pushTeamId(row.id, 12);
        }
        for (const row of (campusRes.data ?? []) as Array<{ readonly team_id: string }>) {
          pushTeamId(row.team_id, 12);
        }
        for (const row of (codeRes.data ?? []) as Array<{ readonly id: string }>) {
          pushTeamId(row.id, 12);
        }
      };

      await runTextSearch(safeNeedle);

      // Multi-token fallback (e.g. "axion kasuni") if exact phrase returned zero hits
      if (teamIds.length === 0 && safeNeedle.includes(" ")) {
        const longestToken = safeNeedle
          .split(" ")
          .filter((t) => t.length >= 2)
          .sort((a, b) => b.length - a.length)[0];
        if (longestToken) {
          await runTextSearch(longestToken);
        }
      }
    }

    if (teamIds.length === 0) {
      return [];
    }

    const [teamsRes, membersRes] = await Promise.all([
      supabase
        .from("teams")
        .select("id, team_code, team_name, university_name, team_size")
        .in("id", teamIds),
      supabase
        .from("team_members")
        .select(
          "team_id, member_code, member_order, role, preferred_name, personal_email, campus_id, checked_in, checked_in_at"
        )
        .in("team_id", teamIds)
        .order("member_order", { ascending: true }),
    ]);

    if (teamsRes.error) {
      throw new Error(
        `Supabase team lookup failed: ${teamsRes.error.code ?? "unknown"}`
      );
    }
    if (membersRes.error) {
      throw new Error(
        `Supabase member lookup failed: ${membersRes.error.code ?? "unknown"}`
      );
    }

    const membersByTeam = new Map<string, CheckinLookupMember[]>();
    for (const m of (membersRes.data ?? []) as LookupMemberRow[]) {
      const list = membersByTeam.get(m.team_id) ?? [];
      list.push({
        memberCode: m.member_code,
        memberOrder: m.member_order,
        role: m.role,
        roleLabel: MEMBER_ROLE_LABELS[m.role],
        preferredName: m.preferred_name,
        personalEmail: m.personal_email,
        campusId: m.campus_id,
        checkedIn: m.checked_in,
        checkedInAtIso: m.checked_in_at,
      });
      membersByTeam.set(m.team_id, list);
    }

    const teamMap = new Map<string, LookupTeamRow>();
    for (const row of (teamsRes.data ?? []) as LookupTeamRow[]) {
      teamMap.set(row.id, row);
    }

    const orderedTeams: CheckinLookupTeam[] = [];
    for (const id of teamIds) {
      const row = teamMap.get(id);
      if (!row) continue;
      orderedTeams.push({
        teamCode: row.team_code,
        teamName: row.team_name,
        universityName: row.university_name,
        teamSize: row.team_size,
        members: membersByTeam.get(row.id) ?? [],
      });
    }

    return orderedTeams;
  }
}

