export type TeamSize = 2 | 3;

export type RegistrationMemberRole = "leader" | "member_01" | "member_02";

export type RegistrationStepKey =
  | "team"
  | "leader"
  | "member_01"
  | "member_02"
  | "review"
  | "confirmed";

export interface RegistrationMemberInput {
  readonly role: RegistrationMemberRole;
  readonly preferredName: string;
  readonly personalEmail: string;
  readonly whatsappNumber: string;
  readonly campusId: string;
}

export interface RegistrationSubmissionPayload {
  readonly teamName: string;
  readonly teamSize: TeamSize;
  readonly university: string;
  readonly customUniversityName?: string;
  readonly sameUniversityConfirmed: boolean;
  readonly confirmStemEligibility: boolean;
  readonly confirmPrivacyPolicy: boolean;
  readonly website?: string;
  readonly members: readonly RegistrationMemberInput[];
}

export type RegistrationFieldErrors = Partial<Record<string, string>>;

export type MemberEmailDeliveryStatus = "sent" | "failed" | "pending";
export type TeamEmailDeliveryStatus = "sent" | "partial" | "failed" | "pending";

export interface ConfirmedMemberSummary {
  readonly role: RegistrationMemberRole;
  readonly roleLabel: string;
  readonly memberOrder: 1 | 2 | 3;
  readonly memberCode: string;
  readonly preferredName: string;
  readonly personalEmail: string;
  readonly whatsappNumber: string;
  readonly campusId: string;
  readonly qrCodeDataUrl: string;
  readonly qrPayload: string;
  readonly emailDelivered: boolean;
  readonly emailStatus: MemberEmailDeliveryStatus;
}

export interface RegistrationConfirmationData {
  readonly teamCode: string;
  readonly teamName: string;
  readonly teamSize: TeamSize;
  readonly universityName: string;
  readonly leaderEmail: string;
  readonly qrCodeDataUrl: string;
  readonly qrPayload: string;
  readonly members: readonly ConfirmedMemberSummary[];
  readonly emailSent: boolean;
  readonly emailStatus: TeamEmailDeliveryStatus;
  readonly emailDeliveredCount: number;
  readonly emailStatusMessage: string;
  readonly registeredAtIso: string;
}

export interface RegistrationApiSuccessResponse {
  readonly ok: true;
  readonly data: RegistrationConfirmationData;
}

export interface RegistrationApiErrorResponse {
  readonly ok: false;
  readonly code:
    | "INVALID_REQUEST"
    | "VALIDATION_ERROR"
    | "CONFLICT"
    | "RATE_LIMITED"
    | "PAYLOAD_TOO_LARGE"
    | "SERVICE_UNAVAILABLE"
    | "SERVER_ERROR";
  readonly message: string;
  readonly fieldErrors?: RegistrationFieldErrors;
}

export type RegistrationApiResponse =
  | RegistrationApiSuccessResponse
  | RegistrationApiErrorResponse;

export interface CheckEmailSuccessResponse {
  readonly ok: true;
  readonly available: boolean;
  readonly message: string;
}

export type CheckEmailApiResponse =
  | CheckEmailSuccessResponse
  | RegistrationApiErrorResponse;

export interface ResendPassSuccessResponse {
  readonly ok: true;
  readonly memberCode: string;
  readonly teamCode: string;
  readonly memberEmailStatus: MemberEmailDeliveryStatus;
  readonly teamEmailStatus: TeamEmailDeliveryStatus;
  readonly attemptId: string;
  readonly message: string;
}

export type ResendPassApiResponse =
  | ResendPassSuccessResponse
  | RegistrationApiErrorResponse;
