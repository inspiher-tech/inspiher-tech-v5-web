"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { ArrowUpRightIcon, CloseIcon } from "@/components/layout/Icons";
import { useSiteExperience } from "@/components/layout/SiteExperienceProvider";
import {
  CERTIFICATE_NAME_HELPER,
  MEMBER_ROLE_LABELS,
  REGISTRATION_MODAL_COPY,
  UNIVERSITY_OPTIONS,
} from "@/data/registration";
import {
  REGISTRATION_CLOSED_MESSAGE,
  REGISTRATION_LOCKED_MESSAGE,
} from "@/data/site";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import { useKeydown } from "@/hooks/useKeydown";
import {
  cleanText,
  getExpectedRoles,
  validateDuplicateMembers,
  validateMemberFields,
  validateTeamStepFields,
} from "@/lib/registrationValidation";
import { downloadTeamPassPdf } from "@/lib/teamPassPdf";
import type {
  CheckEmailApiResponse,
  RegistrationApiResponse,
  RegistrationConfirmationData,
  RegistrationFieldErrors,
  RegistrationMemberInput,
  RegistrationMemberRole,
  RegistrationStepKey,
  TeamSize,
} from "@/types/registration";
import styles from "./RegistrationModal.module.css";

interface MemberDraft {
  preferredName: string;
  personalEmail: string;
  whatsappNumber: string;
  campusId: string;
}

interface FormDraftState {
  teamName: string;
  teamSize: TeamSize;
  university: string;
  customUniversityName: string;
  sameUniversityConfirmed: boolean;
  leader: MemberDraft;
  member_01: MemberDraft;
  member_02: MemberDraft;
}

type EmailCheckStatus = "idle" | "checking" | "available" | "taken" | "unavailable";

interface EmailAvailabilityState {
  readonly status: EmailCheckStatus;
  readonly checkedEmail: string;
  readonly message: string;
}

const INITIAL_EMAIL_CHECK: EmailAvailabilityState = {
  status: "idle",
  checkedEmail: "",
  message: "",
};

const EMAIL_FORMAT_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const createEmptyMember = (): MemberDraft => ({
  preferredName: "",
  personalEmail: "",
  whatsappNumber: "",
  campusId: "",
});

const createInitialDraft = (): FormDraftState => ({
  teamName: "",
  teamSize: 2,
  university: "",
  customUniversityName: "",
  sameUniversityConfirmed: false,
  leader: createEmptyMember(),
  member_01: createEmptyMember(),
  member_02: createEmptyMember(),
});

function getFormStepOrder(teamSize: TeamSize): readonly RegistrationStepKey[] {
  return teamSize === 3
    ? ["team", "leader", "member_01", "member_02"]
    : ["team", "leader", "member_01"];
}

function getStepLabel(step: RegistrationStepKey): string {
  switch (step) {
    case "team":
      return "Team Setup";
    case "leader":
      return "Team Leader";
    case "member_01":
      return "Member 01";
    case "member_02":
      return "Member 02";
    case "review":
      return "Review";
    case "confirmed":
      return "Confirmed";
  }
}

function findStepForFieldErrors(
  fieldErrors: RegistrationFieldErrors,
  teamSize: TeamSize
): RegistrationStepKey {
  const keys = Object.keys(fieldErrors);
  if (
    keys.some(
      (k) =>
        k === "teamName" ||
        k === "teamSize" ||
        k === "university" ||
        k === "customUniversityName" ||
        k === "sameUniversityConfirmed"
    )
  ) {
    return "team";
  }
  if (keys.some((k) => k.startsWith("members.leader"))) {
    return "leader";
  }
  if (keys.some((k) => k.startsWith("members.member_01"))) {
    return "member_01";
  }
  if (teamSize === 3 && keys.some((k) => k.startsWith("members.member_02"))) {
    return "member_02";
  }
  if (
    keys.some(
      (k) => k === "confirmStemEligibility" || k === "confirmPrivacyPolicy"
    )
  ) {
    return "review";
  }
  return "team";
}

function resolveDisplayUniversity(draft: FormDraftState): string {
  if (draft.university === "Other") {
    return cleanText(draft.customUniversityName) || "Other";
  }
  return cleanText(draft.university);
}

export function RegistrationModal() {
  const {
    isRegistrationOpen,
    isRegistrationLive,
    registrationWindowState,
    closeRegistration,
    activeLegalTab,
    isReducedMotion,
  } = useSiteExperience();

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const cardBodyRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const headingId = useId();

  const [entered, setEntered] = useState(false);
  const [currentStep, setCurrentStep] = useState<RegistrationStepKey>("team");
  const [returnToReview, setReturnToReview] = useState(false);
  const [teamSizeBeforeEdit, setTeamSizeBeforeEdit] = useState<TeamSize>(2);
  const [draft, setDraft] = useState<FormDraftState>(createInitialDraft);
  const [fieldErrors, setFieldErrors] = useState<RegistrationFieldErrors>({});
  const [emailChecks, setEmailChecks] = useState<
    Record<RegistrationMemberRole, EmailAvailabilityState>
  >({
    leader: INITIAL_EMAIL_CHECK,
    member_01: INITIAL_EMAIL_CHECK,
    member_02: INITIAL_EMAIL_CHECK,
  });
  const [confirmStemEligibility, setConfirmStemEligibility] = useState(false);
  const [confirmPrivacyPolicy, setConfirmPrivacyPolicy] = useState(false);
  const [reviewCheckError, setReviewCheckError] = useState(false);
  const [honeypot, setHoneypot] = useState("");
  const honeypotRef = useRef("");
  const [formError, setFormError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmation, setConfirmation] =
    useState<RegistrationConfirmationData | null>(null);
  const [copiedTarget, setCopiedTarget] = useState<string | null>(null);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [pdfFeedback, setPdfFeedback] = useState<string>("");

  const isVisible = isRegistrationOpen && entered;
  const isHidden = !isRegistrationOpen && !entered;
  const isLegalOpenOnTop = activeLegalTab !== null;

  useFocusTrap(dialogRef, isRegistrationOpen && !isLegalOpenOnTop);
  useKeydown(
    "Escape",
    closeRegistration,
    isRegistrationOpen && !isLegalOpenOnTop && !isSubmitting
  );

  const scrollBodyToTop = useCallback(() => {
    if (cardBodyRef.current) {
      cardBodyRef.current.scrollTop = 0;
    }
  }, []);

  useEffect(() => {
    if (isRegistrationOpen) {
      scrollBodyToTop();
      const raf = window.requestAnimationFrame(() => {
        setEntered(true);
        closeBtnRef.current?.focus({ preventScroll: true });
      });
      return () => window.cancelAnimationFrame(raf);
    }

    const delay = isReducedMotion ? 0 : 350;
    const timer = window.setTimeout(() => {
      setEntered(false);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [isRegistrationOpen, isReducedMotion, scrollBodyToTop]);

  // Debounced server email availability check for whichever member step is active
  const activeRoleForEmailCheck: RegistrationMemberRole | null =
    currentStep === "leader" ||
    currentStep === "member_01" ||
    currentStep === "member_02"
      ? currentStep
      : null;

  const activeEmailValue = activeRoleForEmailCheck
    ? cleanText(draft[activeRoleForEmailCheck].personalEmail).toLowerCase()
    : "";

  const activeRoles = getExpectedRoles(draft.teamSize);
  const otherEnteredEmails = activeRoleForEmailCheck
    ? activeRoles
        .filter((r) => r !== activeRoleForEmailCheck)
        .map((r) => cleanText(draft[r].personalEmail).toLowerCase())
        .filter(Boolean)
    : [];

  const hasLocalDuplicate =
    Boolean(activeEmailValue) && otherEnteredEmails.includes(activeEmailValue);

  useEffect(() => {
    if (
      !isRegistrationOpen ||
      !activeRoleForEmailCheck ||
      !activeEmailValue ||
      !EMAIL_FORMAT_REGEX.test(activeEmailValue) ||
      hasLocalDuplicate
    ) {
      return;
    }

    const controller = new AbortController();
    const role = activeRoleForEmailCheck;
    const targetEmail = activeEmailValue;

    const timer = window.setTimeout(async () => {
      setEmailChecks((prev) => ({
        ...prev,
        [role]: {
          status: "checking",
          checkedEmail: targetEmail,
          message: "Checking email availability...",
        },
      }));

      try {
        const res = await fetch("/api/v1/registrations/check-email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: targetEmail,
            website: honeypotRef.current,
          }),
          signal: controller.signal,
        });
        const body = (await res.json()) as CheckEmailApiResponse;
        if (controller.signal.aborted) return;

        if (!res.ok || !body.ok) {
          setEmailChecks((prev) => ({
            ...prev,
            [role]: {
              status: "unavailable",
              checkedEmail: targetEmail,
              message: "",
            },
          }));
          return;
        }

        setEmailChecks((prev) => ({
          ...prev,
          [role]: {
            status: body.available ? "available" : "taken",
            checkedEmail: targetEmail,
            message: body.message,
          },
        }));
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setEmailChecks((prev) => ({
          ...prev,
          [role]: {
            status: "unavailable",
            checkedEmail: targetEmail,
            message: "",
          },
        }));
      }
    }, 450);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [
    isRegistrationOpen,
    activeRoleForEmailCheck,
    activeEmailValue,
    hasLocalDuplicate,
  ]);

  const formStepOrder = getFormStepOrder(draft.teamSize);
  const totalStepperCount = formStepOrder.length + 1; // +1 for Review
  const currentIndex =
    currentStep === "review" || currentStep === "confirmed"
      ? formStepOrder.length
      : Math.max(0, formStepOrder.indexOf(currentStep));

  const updateTeamField = useCallback(
    <K extends keyof FormDraftState>(key: K, value: FormDraftState[K]) => {
      setDraft((prev) => {
        const next: FormDraftState = { ...prev, [key]: value };
        if (key === "university" && value !== "Other") {
          next.customUniversityName = "";
        }
        return next;
      });
      setFieldErrors((prev) => {
        const copy = { ...prev };
        let changed = false;
        if (copy[key]) {
          delete copy[key];
          changed = true;
        }
        if (key === "university" && value !== "Other" && copy.customUniversityName) {
          delete copy.customUniversityName;
          changed = true;
        }
        if (key === "teamSize" && value === 2) {
          for (const k of Object.keys(copy)) {
            if (k.startsWith("members.member_02.")) {
              delete copy[k];
              changed = true;
            }
          }
        }
        return changed ? copy : prev;
      });
      setFormError("");
    },
    []
  );

  const updateMemberField = useCallback(
    (
      role: RegistrationMemberRole,
      field: keyof MemberDraft,
      value: string
    ) => {
      setDraft((prev) => ({
        ...prev,
        [role]: {
          ...prev[role],
          [field]: value,
        },
      }));
      const errKey = `members.${role}.${field}`;
      setFieldErrors((prev) => {
        if (!prev[errKey]) return prev;
        const copy = { ...prev };
        delete copy[errKey];
        return copy;
      });
      if (field === "personalEmail") {
        setEmailChecks((prev) => ({
          ...prev,
          [role]: INITIAL_EMAIL_CHECK,
        }));
      }
      setFormError("");
    },
    []
  );

  const validateSingleStep = useCallback(
    (step: RegistrationStepKey): boolean => {
      if (step === "team") {
        const errors = validateTeamStepFields({
          teamName: draft.teamName,
          teamSize: draft.teamSize,
          university: draft.university,
          customUniversityName: draft.customUniversityName,
          sameUniversityConfirmed: draft.sameUniversityConfirmed,
        });
        setFieldErrors(errors);
        if (Object.keys(errors).length > 0) {
          setFormError("Please complete the highlighted team setup fields.");
          scrollBodyToTop();
          return false;
        }
        setFormError("");
        return true;
      }

      if (step === "leader" || step === "member_01" || step === "member_02") {
        const roles = getExpectedRoles(draft.teamSize);
        const stepIdx = roles.indexOf(step);
        const compareRoles = roles.filter((r, idx) => {
          if (idx <= stepIdx) return true;
          return (
            Boolean(cleanText(draft[r].personalEmail)) ||
            Boolean(cleanText(draft[r].campusId))
          );
        });

        const map = new Map<
          RegistrationMemberRole,
          Partial<RegistrationMemberInput>
        >();
        for (const role of compareRoles) {
          map.set(role, { role, ...draft[role] });
        }

        const dupErrors = validateDuplicateMembers(compareRoles, map);
        const stepSpecificDupErrors: RegistrationFieldErrors = {};
        const stepEmail = cleanText(draft[step].personalEmail).toLowerCase();
        const stepCampus = cleanText(draft[step].campusId).toUpperCase();

        if (stepEmail) {
          const conflictingRole = compareRoles.find(
            (r) =>
              r !== step &&
              cleanText(draft[r].personalEmail).toLowerCase() === stepEmail
          );
          if (conflictingRole) {
            stepSpecificDupErrors[`members.${step}.personalEmail`] =
              dupErrors[`members.${step}.personalEmail`] ??
              `Duplicate email: already used by ${MEMBER_ROLE_LABELS[conflictingRole]}.`;
          }
        }
        if (stepCampus) {
          const conflictingRole = compareRoles.find(
            (r) =>
              r !== step &&
              cleanText(draft[r].campusId).toUpperCase() === stepCampus
          );
          if (conflictingRole) {
            stepSpecificDupErrors[`members.${step}.campusId`] =
              dupErrors[`members.${step}.campusId`] ??
              `Duplicate Campus ID: already used by ${MEMBER_ROLE_LABELS[conflictingRole]}.`;
          }
        }

        const errors: RegistrationFieldErrors = {
          ...validateMemberFields(step, draft[step]),
          ...stepSpecificDupErrors,
        };

        const checkState = emailChecks[step];
        if (
          !errors[`members.${step}.personalEmail`] &&
          checkState.checkedEmail === stepEmail &&
          checkState.status === "taken"
        ) {
          errors[`members.${step}.personalEmail`] = checkState.message;
        }

        setFieldErrors(errors);
        if (Object.keys(errors).length > 0) {
          setFormError("Please fix the highlighted member details.");
          scrollBodyToTop();
          return false;
        }
        setFormError("");
        return true;
      }

      return true;
    },
    [draft, emailChecks, scrollBodyToTop]
  );

  const goToStep = useCallback(
    (step: RegistrationStepKey, opts?: { keepReturnToReview?: boolean }) => {
      setFormError("");
      setFieldErrors({});
      if (!opts?.keepReturnToReview) {
        setReturnToReview(false);
      }
      setCurrentStep(step);
      scrollBodyToTop();
    },
    [scrollBodyToTop]
  );

  const handleContinueFromStep = () => {
    if (!validateSingleStep(currentStep)) return;

    if (returnToReview) {
      if (
        currentStep === "team" &&
        draft.teamSize === 3 &&
        teamSizeBeforeEdit === 2
      ) {
        const m2Errors = validateMemberFields("member_02", draft.member_02);
        if (Object.keys(m2Errors).length > 0) {
          setReturnToReview(false);
          setCurrentStep("member_02");
          scrollBodyToTop();
          return;
        }
      }
      setReturnToReview(false);
      setCurrentStep("review");
      scrollBodyToTop();
      return;
    }

    const next = formStepOrder[currentIndex + 1];
    if (next) {
      setCurrentStep(next);
    } else {
      setCurrentStep("review");
    }
    scrollBodyToTop();
  };

  const handleBack = () => {
    setFormError("");
    setFieldErrors({});
    setReviewCheckError(false);

    if (currentStep === "review") {
      const lastFormStep = formStepOrder[formStepOrder.length - 1];
      setReturnToReview(false);
      setCurrentStep(lastFormStep ?? "team");
      scrollBodyToTop();
      return;
    }

    setReturnToReview(false);
    const prev = formStepOrder[currentIndex - 1];
    if (prev) {
      setCurrentStep(prev);
      scrollBodyToTop();
    }
  };

  const handleEditFromReview = (targetStep: RegistrationStepKey) => {
    setFormError("");
    setFieldErrors({});
    setReviewCheckError(false);
    setTeamSizeBeforeEdit(draft.teamSize);
    setReturnToReview(true);
    setCurrentStep(targetStep);
    scrollBodyToTop();
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isRegistrationLive) {
      setFormError(
        registrationWindowState === "closed"
          ? REGISTRATION_CLOSED_MESSAGE
          : REGISTRATION_LOCKED_MESSAGE
      );
      return;
    }
    if (isSubmitting) return;

    if (currentStep !== "review") {
      handleContinueFromStep();
      return;
    }

    if (!confirmStemEligibility || !confirmPrivacyPolicy) {
      setReviewCheckError(true);
      return;
    }
    setReviewCheckError(false);

    const roles = getExpectedRoles(draft.teamSize);
    const membersMap = new Map<
      RegistrationMemberRole,
      Partial<RegistrationMemberInput>
    >();
    for (const role of roles) {
      membersMap.set(role, { role, ...draft[role] });
    }

    const combinedErrors: RegistrationFieldErrors = {
      ...validateTeamStepFields({
        teamName: draft.teamName,
        teamSize: draft.teamSize,
        university: draft.university,
        customUniversityName: draft.customUniversityName,
        sameUniversityConfirmed: draft.sameUniversityConfirmed,
      }),
    };
    for (const role of roles) {
      Object.assign(combinedErrors, validateMemberFields(role, draft[role]));
      const checkState = emailChecks[role];
      const currentEmail = cleanText(draft[role].personalEmail).toLowerCase();
      if (
        !combinedErrors[`members.${role}.personalEmail`] &&
        checkState.checkedEmail === currentEmail &&
        checkState.status === "taken"
      ) {
        combinedErrors[`members.${role}.personalEmail`] = checkState.message;
      }
    }
    Object.assign(combinedErrors, validateDuplicateMembers(roles, membersMap));

    if (Object.keys(combinedErrors).length > 0) {
      setFieldErrors(combinedErrors);
      setReturnToReview(false);
      setFormError("Please review the highlighted registration fields.");
      setCurrentStep(findStepForFieldErrors(combinedErrors, draft.teamSize));
      scrollBodyToTop();
      return;
    }

    setIsSubmitting(true);
    setFormError("");

    try {
      const payload = {
        teamName: cleanText(draft.teamName),
        teamSize: draft.teamSize,
        university: cleanText(draft.university),
        ...(draft.university === "Other"
          ? { customUniversityName: cleanText(draft.customUniversityName) }
          : {}),
        sameUniversityConfirmed: draft.sameUniversityConfirmed,
        confirmStemEligibility,
        confirmPrivacyPolicy,
        website: honeypotRef.current,
        members: roles.map((role) => ({
          role,
          preferredName: cleanText(draft[role].preferredName),
          personalEmail: cleanText(draft[role].personalEmail).toLowerCase(),
          whatsappNumber: cleanText(draft[role].whatsappNumber),
          campusId: cleanText(draft[role].campusId),
        })),
      };

      const response = await fetch("/api/v1/registrations", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const body = (await response.json()) as RegistrationApiResponse;
      if (!response.ok || !body.ok) {
        const errorBody = body.ok ? null : body;
        const serverFields = errorBody?.fieldErrors ?? {};
        setFieldErrors(serverFields);
        setFormError(
          errorBody?.message ??
            "Could not complete registration. Please review your details and try again."
        );
        if (Object.keys(serverFields).length > 0) {
          setReturnToReview(false);
          setCurrentStep(findStepForFieldErrors(serverFields, draft.teamSize));
        }
        scrollBodyToTop();
        return;
      }

      setConfirmation(body.data);
      setReturnToReview(false);
      setCurrentStep("confirmed");
      setCopiedTarget(null);
      scrollBodyToTop();
    } catch {
      setFormError(
        "Network error while contacting the registration server. Please check your connection and retry."
      );
      scrollBodyToTop();
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyText = async (targetKey: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedTarget(targetKey);
      window.setTimeout(() => {
        setCopiedTarget((prev) => (prev === targetKey ? null : prev));
      }, 2200);
    } catch {
      setCopiedTarget(null);
    }
  };

  const handleDownloadTeamPdf = async () => {
    if (!confirmation || isGeneratingPdf) return;
    setIsGeneratingPdf(true);
    setPdfFeedback("");
    try {
      const fileName = await downloadTeamPassPdf(confirmation);
      setPdfFeedback(`Saved ${fileName}`);
      window.setTimeout(() => {
        setPdfFeedback((prev) => (prev === `Saved ${fileName}` ? "" : prev));
      }, 3200);
    } catch {
      setPdfFeedback("Could not generate PDF. Try saving individual QRs.");
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const handleReset = () => {
    setDraft(createInitialDraft());
    setFieldErrors({});
    setEmailChecks({
      leader: INITIAL_EMAIL_CHECK,
      member_01: INITIAL_EMAIL_CHECK,
      member_02: INITIAL_EMAIL_CHECK,
    });
    setConfirmStemEligibility(false);
    setConfirmPrivacyPolicy(false);
    setReviewCheckError(false);
    honeypotRef.current = "";
    setHoneypot("");
    setReturnToReview(false);
    setFormError("");
    setConfirmation(null);
    setCopiedTarget(null);
    setPdfFeedback("");
    setCurrentStep("team");
    scrollBodyToTop();
  };

  const renderMemberStep = (role: RegistrationMemberRole) => {
    const member = draft[role];
    const roleLabel = MEMBER_ROLE_LABELS[role];
    const nameErr = fieldErrors[`members.${role}.preferredName`];
    const emailErr = fieldErrors[`members.${role}.personalEmail`];
    const waErr = fieldErrors[`members.${role}.whatsappNumber`];
    const idErr = fieldErrors[`members.${role}.campusId`];

    const emailCheck = emailChecks[role];
    const normalizedInputEmail = cleanText(member.personalEmail).toLowerCase();
    const isLocallyDuplicatedEmail =
      Boolean(normalizedInputEmail) &&
      activeRoles
        .filter((r) => r !== role)
        .some(
          (r) =>
            cleanText(draft[r].personalEmail).toLowerCase() ===
            normalizedInputEmail
        );

    const showLiveEmailStatus =
      !emailErr &&
      !isLocallyDuplicatedEmail &&
      emailCheck.checkedEmail === normalizedInputEmail &&
      (emailCheck.status === "checking" ||
        emailCheck.status === "available" ||
        emailCheck.status === "taken");

    const displayUniversity = resolveDisplayUniversity(draft) || "Selected University";

    return (
      <div className={styles.fields} key={role}>
        <p className={styles.sectionLead}>
          Enter verified details for <strong>{roleLabel}</strong> ({displayUniversity}).
        </p>

        <div className={styles.field}>
          <div className={styles.labelRow}>
            <label
              className={styles.fieldLabel}
              htmlFor={`reg-${role}-preferredName`}
            >
              Preferred Name <span className={styles.reqMark}>*</span>
            </label>
          </div>
          <input
            id={`reg-${role}-preferredName`}
            name={`members.${role}.preferredName`}
            type="text"
            className={`${styles.input} ${nameErr ? styles.inputError : ""}`}
            placeholder="e.g. Nethmi Perera"
            value={member.preferredName}
            onChange={(e) =>
              updateMemberField(role, "preferredName", e.target.value)
            }
            aria-invalid={Boolean(nameErr)}
            aria-describedby={
              nameErr
                ? `reg-${role}-cert-help reg-${role}-preferredName-err`
                : `reg-${role}-cert-help`
            }
            required
          />
          <span id={`reg-${role}-cert-help`} className={styles.helper}>
            {CERTIFICATE_NAME_HELPER}
          </span>
          {nameErr && (
            <span
              id={`reg-${role}-preferredName-err`}
              className={styles.errorText}
              role="alert"
            >
              {nameErr}
            </span>
          )}
        </div>

        <div className={styles.fieldGrid2}>
          <div className={styles.field}>
            <label
              className={styles.fieldLabel}
              htmlFor={`reg-${role}-personalEmail`}
            >
              Personal Email <span className={styles.reqMark}>*</span>
            </label>
            <input
              id={`reg-${role}-personalEmail`}
              name={`members.${role}.personalEmail`}
              type="email"
              autoComplete="email"
              className={`${styles.input} ${
                emailErr || emailCheck.status === "taken"
                  ? styles.inputError
                  : ""
              }`}
              placeholder="name@example.com"
              value={member.personalEmail}
              onChange={(e) =>
                updateMemberField(role, "personalEmail", e.target.value)
              }
              aria-invalid={Boolean(emailErr) || emailCheck.status === "taken"}
              aria-describedby={`reg-${role}-email-status`}
              required
            />
            {emailErr ? (
              <span
                id={`reg-${role}-email-status`}
                className={styles.errorText}
                role="alert"
              >
                {emailErr}
              </span>
            ) : (
              showLiveEmailStatus && (
                <span
                  id={`reg-${role}-email-status`}
                  className={styles.emailStatus}
                  data-state={emailCheck.status}
                  data-email-check-status={emailCheck.status}
                  aria-live="polite"
                >
                  {emailCheck.message}
                </span>
              )
            )}
          </div>

          <div className={styles.field}>
            <label
              className={styles.fieldLabel}
              htmlFor={`reg-${role}-whatsappNumber`}
            >
              WhatsApp Number <span className={styles.reqMark}>*</span>
            </label>
            <input
              id={`reg-${role}-whatsappNumber`}
              name={`members.${role}.whatsappNumber`}
              type="tel"
              autoComplete="tel"
              className={`${styles.input} ${waErr ? styles.inputError : ""}`}
              placeholder="+94 77 123 4567"
              value={member.whatsappNumber}
              onChange={(e) =>
                updateMemberField(role, "whatsappNumber", e.target.value)
              }
              aria-invalid={Boolean(waErr)}
              aria-describedby={waErr ? `reg-${role}-whatsapp-err` : undefined}
              required
            />
            {waErr && (
              <span
                id={`reg-${role}-whatsapp-err`}
                className={styles.errorText}
                role="alert"
              >
                {waErr}
              </span>
            )}
          </div>
        </div>

        <div className={styles.field}>
          <label
            className={styles.fieldLabel}
            htmlFor={`reg-${role}-campusId`}
          >
            University / Campus ID <span className={styles.reqMark}>*</span>
          </label>
          <input
            id={`reg-${role}-campusId`}
            name={`members.${role}.campusId`}
            type="text"
            className={`${styles.input} ${idErr ? styles.inputError : ""}`}
            placeholder="e.g. AA221045 / IT21048290"
            value={member.campusId}
            onChange={(e) =>
              updateMemberField(role, "campusId", e.target.value)
            }
            aria-invalid={Boolean(idErr)}
            aria-describedby={idErr ? `reg-${role}-campusId-err` : undefined}
            required
          />
          {idErr && (
            <span
              id={`reg-${role}-campusId-err`}
              className={styles.errorText}
              role="alert"
            >
              {idErr}
            </span>
          )}
        </div>
      </div>
    );
  };

  const renderReviewStep = () => {
    const roles = getExpectedRoles(draft.teamSize);
    const displayUni = resolveDisplayUniversity(draft) || "—";

    return (
      <div className={styles.fields} key="review">
        <p className={styles.sectionLead}>
          Check everything below. Once you submit, your registration is final and
          cannot be edited, so fix any mistakes now.
        </p>

        <div className={styles.reviewStack}>
          <section className={styles.reviewCard}>
            <header className={styles.reviewHead}>
              <h3 className={styles.reviewTitle}>Team</h3>
              <button
                type="button"
                className={styles.editBtn}
                onClick={() => handleEditFromReview("team")}
              >
                Edit
              </button>
            </header>
            <dl className={styles.reviewList}>
              <div>
                <dt>Team name</dt>
                <dd>{cleanText(draft.teamName) || "—"}</dd>
              </div>
              <div>
                <dt>University</dt>
                <dd>{displayUni}</dd>
              </div>
              <div>
                <dt>Team size</dt>
                <dd>{draft.teamSize} members</dd>
              </div>
            </dl>
          </section>

          {roles.map((role) => {
            const member = draft[role];
            return (
              <section className={styles.reviewCard} key={role}>
                <header className={styles.reviewHead}>
                  <h3 className={styles.reviewTitle}>
                    {MEMBER_ROLE_LABELS[role]}
                  </h3>
                  <button
                    type="button"
                    className={styles.editBtn}
                    onClick={() => handleEditFromReview(role)}
                  >
                    Edit
                  </button>
                </header>
                <dl className={styles.reviewList}>
                  <div>
                    <dt>Name on certificate</dt>
                    <dd>{cleanText(member.preferredName) || "—"}</dd>
                  </div>
                  <div>
                    <dt>Email</dt>
                    <dd>{cleanText(member.personalEmail).toLowerCase() || "—"}</dd>
                  </div>
                  <div>
                    <dt>WhatsApp</dt>
                    <dd>{cleanText(member.whatsappNumber) || "—"}</dd>
                  </div>
                  <div>
                    <dt>Campus ID</dt>
                    <dd>{cleanText(member.campusId) || "—"}</dd>
                  </div>
                </dl>
              </section>
            );
          })}
        </div>

        <div className={styles.field}>
          <label className={styles.ruleBox}>
            <input
              type="checkbox"
              checked={confirmStemEligibility}
              onChange={(e) => {
                setConfirmStemEligibility(e.target.checked);
                setReviewCheckError(false);
              }}
            />
            <span>
              Every member is a female undergraduate studying a STEM or IT field,
              and all details above are correct.
            </span>
          </label>
          <label className={styles.ruleBox}>
            <input
              type="checkbox"
              checked={confirmPrivacyPolicy}
              onChange={(e) => {
                setConfirmPrivacyPolicy(e.target.checked);
                setReviewCheckError(false);
              }}
            />
            <span>
              I have read the{" "}
              <a href="#privacy" className={styles.inlineLink}>
                privacy policy
              </a>
              , and understand that winning teams are published after the event
              and that registration is final.
            </span>
          </label>
          {(reviewCheckError ||
            fieldErrors.confirmStemEligibility ||
            fieldErrors.confirmPrivacyPolicy) && (
            <span className={styles.errorText} role="alert">
              {fieldErrors.confirmStemEligibility ||
                fieldErrors.confirmPrivacyPolicy ||
                "Please tick both boxes to submit your registration."}
            </span>
          )}
        </div>
      </div>
    );
  };

  const activeEmailBlocked =
    activeRoleForEmailCheck !== null &&
    emailChecks[activeRoleForEmailCheck].checkedEmail === activeEmailValue &&
    emailChecks[activeRoleForEmailCheck].status === "taken";

  const shouldJumpStraightToReview =
    returnToReview &&
    !(
      currentStep === "team" &&
      draft.teamSize === 3 &&
      teamSizeBeforeEdit === 2 &&
      Object.keys(validateMemberFields("member_02", draft.member_02)).length > 0
    );

  const nextButtonLabel =
    currentStep === "review"
      ? isSubmitting
        ? "Submitting registration..."
        : "Submit Team Registration"
      : shouldJumpStraightToReview || currentIndex === formStepOrder.length - 1
        ? "Review details"
        : "Continue";

  return (
    <div
      ref={dialogRef}
      className={`${styles.overlay} ${isVisible ? styles.open : ""}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby={headingId}
      hidden={isHidden}
      tabIndex={-1}
      data-registration-modal
      onClick={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) {
          closeRegistration();
        }
      }}
    >
      <div
        className={styles.dialogCard}
        data-confirmed={currentStep === "confirmed" ? "true" : undefined}
      >
        <div className={styles.cardHead}>
          <div className={styles.topbar}>
            <span className={styles.badge}>{REGISTRATION_MODAL_COPY.badge}</span>
            <button
              ref={closeBtnRef}
              type="button"
              className={styles.closeBtn}
              aria-label="Close registration modal"
              disabled={isSubmitting}
              onClick={closeRegistration}
            >
              <CloseIcon />
            </button>
          </div>

          <div className={styles.head}>
            <h2 id={headingId} className={styles.title}>
              {REGISTRATION_MODAL_COPY.titleLead}{" "}
              <em>{REGISTRATION_MODAL_COPY.titleEm}</em>
            </h2>
          </div>

          {currentStep !== "confirmed" && (
            <nav className={styles.stepper} aria-label="Registration steps">
              {formStepOrder.map((step, idx) => {
                const isActive = step === currentStep;
                const isDone =
                  currentStep === "review" || idx < currentIndex;
                return (
                  <button
                    key={step}
                    type="button"
                    className={styles.stepBtn}
                    data-active={isActive}
                    data-done={isDone}
                    disabled={!isDone}
                    onClick={() => {
                      if (isDone && !isSubmitting) {
                        goToStep(step);
                      }
                    }}
                  >
                    <span className={styles.stepNum}>0{idx + 1}</span>
                    <span>{getStepLabel(step)}</span>
                  </button>
                );
              })}
              <button
                type="button"
                className={styles.stepBtn}
                data-active={currentStep === "review"}
                data-done={false}
                disabled
              >
                <span className={styles.stepNum}>0{totalStepperCount}</span>
                <span>Review</span>
              </button>
            </nav>
          )}
        </div>

          {currentStep === "confirmed" && confirmation ? (
            <div className={styles.passShell}>
              <div
                ref={cardBodyRef}
                className={styles.cardBody}
                data-registration-body
              >
                {formError && (
                  <div className={styles.bannerError} role="alert">
                    {formError}
                  </div>
                )}
                <div className={styles.passWrap} data-registration-confirmed>
                  <div className={styles.passCard}>
                    <div>
                      <div className={styles.codeEyebrow}>Official team code</div>
                      <div className={styles.teamCodeRow}>
                        <span className={styles.teamCode} data-team-code>
                          {confirmation.teamCode}
                        </span>
                        <button
                          type="button"
                          className={styles.copyBtn}
                          onClick={() =>
                            handleCopyText("team", confirmation.teamCode)
                          }
                        >
                          {copiedTarget === "team" ? "Copied" : "Copy code"}
                        </button>
                      </div>
                      <div className={styles.passMeta}>
                        <span>
                          <strong>Team:</strong> {confirmation.teamName} (
                          {confirmation.teamSize} Members)
                        </span>
                        <span>
                          <strong>University:</strong>{" "}
                          {confirmation.universityName}
                        </span>
                      </div>
                      <div className={styles.pdfActionRow}>
                        <button
                          type="button"
                          className={styles.pdfDownloadBtn}
                          onClick={handleDownloadTeamPdf}
                          disabled={isGeneratingPdf}
                        >
                          {isGeneratingPdf
                            ? "Preparing Team PDF..."
                            : "Download Team PDF"}
                        </button>
                        {pdfFeedback && (
                          <span
                            className={styles.pdfFeedback}
                            aria-live="polite"
                          >
                            {pdfFeedback}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className={styles.qrBox}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={confirmation.qrCodeDataUrl}
                        alt={`Team QR Pass for ${confirmation.teamCode}`}
                        className={styles.qrImg}
                        width={148}
                        height={148}
                      />
                    </div>
                  </div>

                  <div
                    className={styles.statusPill}
                    data-sent={confirmation.emailSent}
                    data-email-status={confirmation.emailStatus}
                    aria-live="polite"
                  >
                    {confirmation.emailStatusMessage}
                  </div>
                  <p className={styles.saveTip}>
                    Download your Team PDF pass above so every member QR and
                    code stays saved offline—email delivery can occasionally be
                    delayed on mobile data.
                  </p>

                  <div className={styles.memberPasses}>
                    {confirmation.members.map((member) => {
                      const isCopied = copiedTarget === member.memberCode;
                      return (
                        <div
                          key={member.memberCode}
                          className={styles.memberPassCard}
                          data-member-pass={member.memberCode}
                        >
                          <div className={styles.memberPassHead}>
                            <span className={styles.summaryRole}>
                              {member.roleLabel}
                            </span>
                            <span className={styles.memberPassCode}>
                              {member.memberCode}
                            </span>
                          </div>
                          <div className={styles.memberQrFrame}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={member.qrCodeDataUrl}
                              alt={`QR Pass for ${member.memberCode}`}
                              className={styles.memberQrImg}
                              width={124}
                              height={124}
                            />
                          </div>
                          <div className={styles.memberPassMeta}>
                            <span className={styles.summaryName}>
                              {member.preferredName}
                            </span>
                            <span className={styles.memberPassCertNote}>
                              {member.campusId} · {member.personalEmail}
                            </span>
                            <div className={styles.memberPassFoot}>
                              <span
                                className={styles.memberDeliveryTag}
                                data-delivered={member.emailDelivered}
                                data-email-status={member.emailStatus}
                              >
                                {member.emailStatus === "sent"
                                  ? "QR pass emailed"
                                  : member.emailStatus === "failed"
                                    ? "Email failed — save pass"
                                    : "Email pending — save pass"}
                              </span>
                              <div className={styles.memberPassActions}>
                                <a
                                  href={member.qrCodeDataUrl}
                                  download={`${member.memberCode.replace("#", "-")}.png`}
                                  className={`${styles.copyBtn} ${styles.copyBtnMini}`}
                                >
                                  Save QR
                                </a>
                                <button
                                  type="button"
                                  className={`${styles.copyBtn} ${styles.copyBtnMini}`}
                                  onClick={() =>
                                    handleCopyText(
                                      member.memberCode,
                                      member.memberCode
                                    )
                                  }
                                >
                                  {isCopied ? "Copied" : "Copy code"}
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className={styles.cardFoot}>
                <div className={styles.actions}>
                  <button
                    type="button"
                    className="btn ghost"
                    onClick={handleReset}
                  >
                    Register another team
                  </button>
                  <div className={styles.actionsEnd}>
                    <button
                      type="button"
                      className="btn ghost"
                      onClick={handleDownloadTeamPdf}
                      disabled={isGeneratingPdf}
                    >
                      {isGeneratingPdf ? "Preparing PDF..." : "Download PDF"}
                    </button>
                    <button
                      type="button"
                      className="btn"
                      onClick={closeRegistration}
                    >
                      Done
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <form className={styles.form} onSubmit={handleSubmit} noValidate>
              <div className={styles.hpTrap} aria-hidden="true">
                <label htmlFor="reg-website">Website</label>
                <input
                  id="reg-website"
                  name="website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={honeypot}
                  onChange={(e) => {
                    honeypotRef.current = e.target.value;
                    setHoneypot(e.target.value);
                  }}
                />
              </div>
              <div
                ref={cardBodyRef}
                className={styles.cardBody}
                data-registration-body
              >
                {formError && (
                  <div className={styles.bannerError} role="alert">
                    {formError}
                  </div>
                )}

                {currentStep === "team" && (
                  <div className={styles.fields} key="team">
                    <p className={styles.sectionLead}>
                      {REGISTRATION_MODAL_COPY.sameUniversityRule}
                    </p>

                    <div className={styles.field}>
                      <label
                        className={styles.fieldLabel}
                        htmlFor="reg-teamName"
                      >
                        Team Name <span className={styles.reqMark}>*</span>
                      </label>
                      <input
                        id="reg-teamName"
                        name="teamName"
                        type="text"
                        className={`${styles.input} ${
                          fieldErrors.teamName ? styles.inputError : ""
                        }`}
                        placeholder="e.g. Neural Valkyries"
                        value={draft.teamName}
                        onChange={(e) =>
                          updateTeamField("teamName", e.target.value)
                        }
                        aria-invalid={Boolean(fieldErrors.teamName)}
                        aria-describedby={
                          fieldErrors.teamName ? "reg-teamName-err" : undefined
                        }
                        required
                      />
                      {fieldErrors.teamName && (
                        <span
                          id="reg-teamName-err"
                          className={styles.errorText}
                          role="alert"
                        >
                          {fieldErrors.teamName}
                        </span>
                      )}
                    </div>

                    <div className={styles.field}>
                      <span className={styles.fieldLabel}>
                        Team Size (2 or 3 Members){" "}
                        <span className={styles.reqMark}>*</span>
                      </span>
                      <div className={styles.sizeGroup}>
                        <button
                          type="button"
                          className={styles.sizeOption}
                          aria-pressed={draft.teamSize === 2}
                          data-team-size="2"
                          onClick={() => updateTeamField("teamSize", 2)}
                        >
                          <strong>2 Members</strong>
                          <span>Team Leader + Member 01</span>
                        </button>
                        <button
                          type="button"
                          className={styles.sizeOption}
                          aria-pressed={draft.teamSize === 3}
                          data-team-size="3"
                          onClick={() => updateTeamField("teamSize", 3)}
                        >
                          <strong>3 Members</strong>
                          <span>Leader + Member 01 + Member 02</span>
                        </button>
                      </div>
                      {fieldErrors.teamSize && (
                        <span className={styles.errorText} role="alert">
                          {fieldErrors.teamSize}
                        </span>
                      )}
                    </div>

                    <div className={styles.field}>
                      <label
                        className={styles.fieldLabel}
                        htmlFor="reg-university"
                      >
                        University / Institute{" "}
                        <span className={styles.reqMark}>*</span>
                      </label>
                      <select
                        id="reg-university"
                        name="university"
                        className={`${styles.select} ${
                          fieldErrors.university ? styles.inputError : ""
                        }`}
                        value={draft.university}
                        onChange={(e) =>
                          updateTeamField("university", e.target.value)
                        }
                        aria-invalid={Boolean(fieldErrors.university)}
                        aria-describedby={
                          fieldErrors.university
                            ? "reg-university-err"
                            : undefined
                        }
                        required
                      >
                        <option value="">Select your university</option>
                        {UNIVERSITY_OPTIONS.map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </select>
                      {fieldErrors.university && (
                        <span
                          id="reg-university-err"
                          className={styles.errorText}
                          role="alert"
                        >
                          {fieldErrors.university}
                        </span>
                      )}
                    </div>

                    {draft.university === "Other" && (
                      <div className={styles.field}>
                        <label
                          className={styles.fieldLabel}
                          htmlFor="reg-customUniversityName"
                        >
                          Specify University Name{" "}
                          <span className={styles.reqMark}>*</span>
                        </label>
                        <input
                          id="reg-customUniversityName"
                          name="customUniversityName"
                          type="text"
                          className={`${styles.input} ${
                            fieldErrors.customUniversityName
                              ? styles.inputError
                              : ""
                          }`}
                          placeholder="Enter official university or institute name"
                          value={draft.customUniversityName}
                          onChange={(e) =>
                            updateTeamField(
                              "customUniversityName",
                              e.target.value
                            )
                          }
                          aria-invalid={Boolean(
                            fieldErrors.customUniversityName
                          )}
                          aria-describedby={
                            fieldErrors.customUniversityName
                              ? "reg-customUniversityName-err"
                              : undefined
                          }
                          required
                        />
                        {fieldErrors.customUniversityName && (
                          <span
                            id="reg-customUniversityName-err"
                            className={styles.errorText}
                            role="alert"
                          >
                            {fieldErrors.customUniversityName}
                          </span>
                        )}
                      </div>
                    )}

                    <div className={styles.field}>
                      <label className={styles.ruleBox}>
                        <input
                          type="checkbox"
                          checked={draft.sameUniversityConfirmed}
                          onChange={(e) =>
                            updateTeamField(
                              "sameUniversityConfirmed",
                              e.target.checked
                            )
                          }
                        />
                        <span>
                          I confirm that all {draft.teamSize} members of our
                          team are currently enrolled at the same university
                          selected above.
                        </span>
                      </label>
                      {fieldErrors.sameUniversityConfirmed && (
                        <span className={styles.errorText} role="alert">
                          {fieldErrors.sameUniversityConfirmed}
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {currentStep === "leader" && renderMemberStep("leader")}
                {currentStep === "member_01" && renderMemberStep("member_01")}
                {currentStep === "member_02" && renderMemberStep("member_02")}
                {currentStep === "review" && renderReviewStep()}
              </div>

              <div className={styles.cardFoot}>
                <div className={styles.actions}>
                  {currentIndex > 0 ? (
                    <button
                      type="button"
                      className="btn ghost"
                      onClick={handleBack}
                      disabled={isSubmitting}
                    >
                      Back
                    </button>
                  ) : (
                    <span className={styles.helper}>
                      Step 1 of {formStepOrder.length}
                    </span>
                  )}

                  <div className={styles.actionsEnd}>
                    {currentStep === "review" ? (
                      <button
                        type="submit"
                        className="btn"
                        disabled={isSubmitting}
                        data-reg-submit
                      >
                        {nextButtonLabel} <ArrowUpRightIcon />
                      </button>
                    ) : (
                      <button
                        type="submit"
                        className="btn"
                        disabled={activeEmailBlocked || isSubmitting}
                        data-reg-next
                      >
                        {nextButtonLabel} <ArrowUpRightIcon />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </form>
          )}
      </div>
    </div>
  );
}
