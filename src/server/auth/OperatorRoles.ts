import { z } from "zod";
import type { OperatorPermissions, OperatorRole } from "@/types/checkin";

export const OperatorRoleSchema = z.enum([
  "super_viewer",
  "desk_operator",
  "export_admin",
  "restricted",
]);

const KNOWN_USER_ROLES: Readonly<Record<string, OperatorRole>> = {
  "m3thum.09": "super_viewer",
  desk_operator_1: "desk_operator",
  desk_operator_2: "desk_operator",
  export_admin: "export_admin",
};

const ROLE_LABELS: Readonly<Record<OperatorRole, string>> = {
  super_viewer: "Super Viewer (Read-Only)",
  desk_operator: "Check-In Operator",
  export_admin: "Export Admin",
  restricted: "Restricted Account",
};

const ROLE_PERMISSIONS: Readonly<Record<OperatorRole, OperatorPermissions>> = {
  super_viewer: {
    canViewDesk: true,
    canVerifyQr: true,
    canLookup: true,
    canConfirmCheckin: false,
    canViewAllActivity: true,
    canViewOwnActivity: true,
    canExportRegistrations: true,
    canExportAttendance: true,
    canViewReports: true,
    canResendPass: false,
  },
  desk_operator: {
    canViewDesk: true,
    canVerifyQr: true,
    canLookup: true,
    canConfirmCheckin: true,
    canViewAllActivity: false,
    canViewOwnActivity: true,
    canExportRegistrations: false,
    canExportAttendance: true,
    canViewReports: true,
    canResendPass: false,
  },
  export_admin: {
    canViewDesk: false,
    canVerifyQr: false,
    canLookup: false,
    canConfirmCheckin: false,
    canViewAllActivity: false,
    canViewOwnActivity: false,
    canExportRegistrations: true,
    canExportAttendance: true,
    canViewReports: true,
    canResendPass: false,
  },
  restricted: {
    canViewDesk: false,
    canVerifyQr: false,
    canLookup: false,
    canConfirmCheckin: false,
    canViewAllActivity: false,
    canViewOwnActivity: false,
    canExportRegistrations: false,
    canExportAttendance: false,
    canViewReports: false,
    canResendPass: false,
  },
};

/**
 * Resolves the authoritative RBAC role for an operator username.
 * Any unrecognized username strictly fails closed to "restricted" (zero privileges),
 * regardless of optional env `role` metadata.
 */
export function resolveOperatorRole(
  username: string,
  _configuredRole?: OperatorRole
): OperatorRole {
  void _configuredRole;
  const normalized = username.trim().toLowerCase();
  return KNOWN_USER_ROLES[normalized] ?? "restricted";
}

export function getOperatorPermissions(
  role: OperatorRole
): OperatorPermissions {
  return ROLE_PERMISSIONS[role] ?? ROLE_PERMISSIONS.restricted;
}

export function getOperatorRoleLabel(role: OperatorRole): string {
  return ROLE_LABELS[role] ?? ROLE_LABELS.restricted;
}
