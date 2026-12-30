"use client";

import { ArrowUpRightIcon } from "@/components/layout/Icons";
import { useSiteExperience } from "@/components/layout/SiteExperienceProvider";
import {
  REGISTRATION_CLOSED_CTA_LABEL,
  REGISTRATION_CLOSED_MESSAGE,
  REGISTRATION_LOCKED_CTA_LABEL,
  REGISTRATION_LOCKED_MESSAGE,
} from "@/data/site";

interface CtaRegisterTriggerProps {
  readonly label: string;
}

export function CtaRegisterTrigger({ label }: CtaRegisterTriggerProps) {
  const { isRegistrationLive, registrationWindowState, openRegistration } =
    useSiteExperience();
  const isClosed = registrationWindowState === "closed";
  const lockedLabel = isClosed
    ? REGISTRATION_CLOSED_CTA_LABEL
    : REGISTRATION_LOCKED_CTA_LABEL;
  const lockedMessage = isClosed
    ? REGISTRATION_CLOSED_MESSAGE
    : REGISTRATION_LOCKED_MESSAGE;

  return (
    <button
      type="button"
      className="btn light"
      disabled={!isRegistrationLive}
      aria-disabled={!isRegistrationLive ? "true" : undefined}
      title={!isRegistrationLive ? lockedMessage : undefined}
      onClick={isRegistrationLive ? openRegistration : undefined}
      data-open-registration
    >
      {isRegistrationLive ? (
        <>
          {label} <ArrowUpRightIcon />
        </>
      ) : (
        lockedLabel
      )}
    </button>
  );
}

