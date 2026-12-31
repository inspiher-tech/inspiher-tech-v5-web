import { UNIVERSITY_OPTIONS } from "@/data/registration";
import type {
  RegistrationFieldErrors,
  RegistrationMemberInput,
  RegistrationMemberRole,
  TeamSize,
} from "@/types/registration";

export const SAME_TEAM_DUPLICATE_EMAIL_MESSAGE =
  "This email is already used by another member in this team.";
export const SAME_TEAM_DUPLICATE_CAMPUS_ID_MESSAGE =
  "This Campus ID is already used by another member in this team.";
export const EXISTING_TEAM_DUPLICATE_EMAIL_MESSAGE =
  "This email is already registered with another team. Use a different email address.";
export const EXISTING_TEAM_DUPLICATE_CAMPUS_ID_MESSAGE =
  "This Campus ID is already registered with another team. Check your ID or contact support.";

const UNIVERSITY_SET = new Set<string>(UNIVERSITY_OPTIONS);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const CAMPUS_ID_REGEX = /^[A-Za-z0-9][A-Za-z0-9/_ -]{1,38}[A-Za-z0-9]$/;
const SL_LOCAL_MOBILE_REGEX = /^07[01245678]\d{7}$/;
const SL_INTL_MOBILE_REGEX = /^\+947[01245678]\d{7}$/;
const INTL_E164_REGEX = /^\+[1-9]\d{7,14}$/;

export interface NormalizedMemberInput {
  readonly role: RegistrationMemberRole;
  readonly roleLabel: string;
  readonly memberOrder: 1 | 2 | 3;
  readonly preferredName: string;
  readonly personalEmail: string;
  readonly whatsappNumber: string;
  readonly campusId: string;
  readonly campusIdNormalized: string;
}

export interface NormalizedRegistrationData {
  readonly teamName: string;
  readonly teamNameNormalized: string;
  readonly teamSize: TeamSize;
  readonly universitySelection: string;
  readonly customUniversityName: string;
  readonly universityName: string;
  readonly universityNameNormalized: string;
  readonly members: readonly NormalizedMemberInput[];
}

export function cleanText(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeWhatsappNumber(value: unknown): string {
  const cleaned = cleanText(value);
  if (!cleaned) return "";
  const stripped = cleaned.replace(/[\s()-]/g, "");
  // Convert Sri Lankan local mobile 07XXXXXXXX format to E.164 +947XXXXXXXX
  if (SL_LOCAL_MOBILE_REGEX.test(stripped)) {
    return `+94${stripped.slice(1)}`;
  }
  return stripped;
}

export function isValidWhatsappNumber(raw: unknown): boolean {
  const cleaned = cleanText(raw);
  if (!cleaned) return false;
  const compact = cleaned.replace(/[\s()-]/g, "");
  if (SL_LOCAL_MOBILE_REGEX.test(compact)) {
    return true;
  }
  if (compact.startsWith("+94")) {
    return SL_INTL_MOBILE_REGEX.test(compact);
  }
  return INTL_E164_REGEX.test(compact);
}

export function getExpectedRoles(teamSize: TeamSize): readonly RegistrationMemberRole[] {
  return teamSize === 3
    ? ["leader", "member_01", "member_02"]
    : ["leader", "member_01"];
}

export function validateTeamStepFields(input: {
  readonly teamName: unknown;
  readonly teamSize: unknown;
  readonly university: unknown;
  readonly customUniversityName?: unknown;
  readonly sameUniversityConfirmed: unknown;
}): RegistrationFieldErrors {
  const errors: RegistrationFieldErrors = {};

  const teamName = cleanText(input.teamName);
  if (!teamName) {
    errors.teamName = "Team name is required.";
  } else if (teamName.length < 2 || teamName.length > 80) {
    errors.teamName = "Team name must be between 2 and 80 characters.";
  }

  if (input.teamSize !== 2 && input.teamSize !== 3) {
    errors.teamSize = "Team size must be 2 or 3 members.";
  }

  const university = cleanText(input.university);
  if (!university || !UNIVERSITY_SET.has(university)) {
    errors.university = "Please select a valid university.";
  } else if (university === "Other") {
    const custom = cleanText(input.customUniversityName);
    if (!custom) {
      errors.customUniversityName = "Please enter your university name.";
    } else if (custom.length < 2 || custom.length > 120) {
      errors.customUniversityName =
        "University name must be between 2 and 120 characters.";
    }
  }

  if (input.sameUniversityConfirmed !== true) {
    errors.sameUniversityConfirmed =
      "Confirm that all team members belong to the same university.";
  }

  return errors;
}

export function validateMemberFields(
  role: RegistrationMemberRole,
  member: Partial<RegistrationMemberInput> | undefined
): RegistrationFieldErrors {
  const errors: RegistrationFieldErrors = {};
  const prefix = `members.${role}`;

  const preferredName = cleanText(member?.preferredName);
  if (!preferredName) {
    errors[`${prefix}.preferredName`] =
      "Preferred name for certificates is required.";
  } else if (preferredName.length < 2 || preferredName.length > 100) {
    errors[`${prefix}.preferredName`] =
      "Preferred name must be between 2 and 100 characters.";
  }

  const email = cleanText(member?.personalEmail).toLowerCase();
  if (!email) {
    errors[`${prefix}.personalEmail`] = "Personal email is required.";
  } else if (email.length > 160 || !EMAIL_REGEX.test(email)) {
    errors[`${prefix}.personalEmail`] = "Enter a valid personal email address.";
  }

  const whatsappRaw = cleanText(member?.whatsappNumber);
  if (!whatsappRaw) {
    errors[`${prefix}.whatsappNumber`] = "WhatsApp number is required.";
  } else if (!isValidWhatsappNumber(whatsappRaw)) {
    errors[`${prefix}.whatsappNumber`] =
      "Enter a valid Sri Lankan mobile number (e.g. 0771234567 or +94 77 123 4567) or an international number starting with +.";
  }

  const campusId = cleanText(member?.campusId);
  if (!campusId) {
    errors[`${prefix}.campusId`] = "Campus ID is required.";
  } else if (campusId.length < 3 || campusId.length > 40 || !CAMPUS_ID_REGEX.test(campusId)) {
    errors[`${prefix}.campusId`] =
      "Enter a valid Campus ID (3-40 alphanumeric characters, '/', '-', '_').";
  }

  return errors;
}

export function validateDuplicateMembers(
  roles: readonly RegistrationMemberRole[],
  membersByRole: ReadonlyMap<RegistrationMemberRole, Partial<RegistrationMemberInput>>
): RegistrationFieldErrors {
  const errors: RegistrationFieldErrors = {};
  const seenEmails = new Map<string, RegistrationMemberRole>();
  const seenCampusIds = new Map<string, RegistrationMemberRole>();

  for (const role of roles) {
    const member = membersByRole.get(role);
    const email = cleanText(member?.personalEmail).toLowerCase();
    const campusId = cleanText(member?.campusId).toUpperCase();

    if (email) {
      const priorRole = seenEmails.get(email);
      if (priorRole) {
        errors[`members.${role}.personalEmail`] =
          SAME_TEAM_DUPLICATE_EMAIL_MESSAGE;
      } else {
        seenEmails.set(email, role);
      }
    }

    if (campusId) {
      const priorRole = seenCampusIds.get(campusId);
      if (priorRole) {
        errors[`members.${role}.campusId`] =
          SAME_TEAM_DUPLICATE_CAMPUS_ID_MESSAGE;
      } else {
        seenCampusIds.set(campusId, role);
      }
    }
  }

  return errors;
}

