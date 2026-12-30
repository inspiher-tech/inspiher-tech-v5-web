import { MEMBER_ROLE_LABELS } from "@/data/registration";
import {
  cleanText,
  getExpectedRoles,
  normalizeWhatsappNumber,
  validateDuplicateMembers,
  validateMemberFields,
  validateTeamStepFields,
  type NormalizedMemberInput,
  type NormalizedRegistrationData,
} from "@/lib/registrationValidation";
import type {
  RegistrationFieldErrors,
  RegistrationMemberInput,
  RegistrationMemberRole,
  TeamSize,
} from "@/types/registration";
import { ValidationError } from "../errors";

interface RawMemberShape {
  readonly role?: unknown;
  readonly preferredName?: unknown;
  readonly personalEmail?: unknown;
  readonly whatsappNumber?: unknown;
  readonly campusId?: unknown;
  readonly university?: unknown;
}

interface RawPayloadShape {
  readonly teamName?: unknown;
  readonly teamSize?: unknown;
  readonly university?: unknown;
  readonly customUniversityName?: unknown;
  readonly sameUniversityConfirmed?: unknown;
  readonly confirmStemEligibility?: unknown;
  readonly confirmPrivacyPolicy?: unknown;
  readonly members?: unknown;
}

const SINGLE_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export class RegistrationValidator {
  public validateEmailQuery(rawEmail: unknown): string {
    const email = cleanText(rawEmail).toLowerCase();
    if (!email || email.length > 160 || !SINGLE_EMAIL_REGEX.test(email)) {
      throw new ValidationError("Please enter a valid email address.", {
        email: "Enter a valid email address.",
      });
    }
    return email;
  }

  public validateAndNormalize(payload: unknown): NormalizedRegistrationData {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      throw new ValidationError("Request body must be a JSON object.", {});
    }

    const raw = payload as RawPayloadShape;
    const errors: RegistrationFieldErrors = {
      ...validateTeamStepFields({
        teamName: raw.teamName,
        teamSize: raw.teamSize,
        university: raw.university,
        customUniversityName: raw.customUniversityName,
        sameUniversityConfirmed: raw.sameUniversityConfirmed,
      }),
    };

    const teamSize: TeamSize = raw.teamSize === 3 ? 3 : 2;
    const expectedRoles = getExpectedRoles(teamSize);
    const resolvedUniversity =
      cleanText(raw.university) === "Other"
        ? cleanText(raw.customUniversityName)
        : cleanText(raw.university);

    if (!Array.isArray(raw.members)) {
      errors.members = "Team members list is required.";
      throw new ValidationError("Please review the highlighted fields.", errors);
    }

    if (raw.members.length !== expectedRoles.length) {
      errors.members = `A team of ${teamSize} requires exactly ${expectedRoles.length} members.`;
    }

    const membersByRole = new Map<
      RegistrationMemberRole,
      Partial<RegistrationMemberInput>
    >();

    raw.members.forEach((entry, index) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
        return;
      }
      const item = entry as RawMemberShape;
      const role = item.role;
      if (role !== "leader" && role !== "member_01" && role !== "member_02") {
        errors[`members.${index}`] = "Invalid member role.";
        return;
      }
      if (!expectedRoles.includes(role)) {
        errors[`members.${role}`] =
          `${MEMBER_ROLE_LABELS[role]} is not allowed for team size ${teamSize}.`;
        return;
      }
      if (membersByRole.has(role)) {
        errors[`members.${role}`] =
          `Duplicate entry for ${MEMBER_ROLE_LABELS[role]}.`;
        return;
      }

      const memberUniversity = cleanText(item.university);
      if (
        memberUniversity &&
        resolvedUniversity &&
        memberUniversity.toLowerCase() !== resolvedUniversity.toLowerCase()
      ) {
        errors[`members.${role}.university`] =
          "All team members must belong to the same university.";
      }

      membersByRole.set(role, {
        role,
        preferredName: cleanText(item.preferredName),
        personalEmail: cleanText(item.personalEmail).toLowerCase(),
        whatsappNumber: cleanText(item.whatsappNumber),
        campusId: cleanText(item.campusId),
      });
    });

    for (const role of expectedRoles) {
      const member = membersByRole.get(role);
      Object.assign(errors, validateMemberFields(role, member));
    }

    if (raw.confirmStemEligibility !== true) {
      errors.confirmStemEligibility =
        "Confirm that every member is a female STEM/IT undergraduate and details are accurate.";
    }

    if (raw.confirmPrivacyPolicy !== true) {
      errors.confirmPrivacyPolicy =
        "Confirm that you have read and accepted the privacy policy.";
    }

    Object.assign(errors, validateDuplicateMembers(expectedRoles, membersByRole));

    if (Object.keys(errors).length > 0) {
      throw new ValidationError("Please correct the highlighted fields.", errors);
    }

    const teamName = cleanText(raw.teamName);
    const universitySelection = cleanText(raw.university);
    const customUniversityName =
      universitySelection === "Other" ? cleanText(raw.customUniversityName) : "";
    const universityName =
      universitySelection === "Other" ? customUniversityName : universitySelection;

    const normalizedMembers: NormalizedMemberInput[] = expectedRoles.map(
      (role, index) => {
        const entry = membersByRole.get(role)!;
        const campusId = cleanText(entry.campusId);
        return {
          role,
          roleLabel: MEMBER_ROLE_LABELS[role],
          memberOrder: (index + 1) as 1 | 2 | 3,
          preferredName: cleanText(entry.preferredName),
          personalEmail: cleanText(entry.personalEmail).toLowerCase(),
          whatsappNumber: normalizeWhatsappNumber(entry.whatsappNumber),
          campusId,
          campusIdNormalized: campusId.toUpperCase(),
        };
      }
    );

    return {
      teamName,
      teamNameNormalized: teamName.toLowerCase(),
      teamSize,
      universitySelection,
      customUniversityName,
      universityName,
      universityNameNormalized: universityName.toLowerCase(),
      members: normalizedMembers,
    };
  }
}

