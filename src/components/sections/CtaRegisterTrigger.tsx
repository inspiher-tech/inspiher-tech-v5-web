"use client";

import { ArrowUpRightIcon } from "@/components/layout/Icons";
import { useSiteExperience } from "@/components/layout/SiteExperienceProvider";
import {
  REGISTRATION_LOCKED_CTA_LABEL,
  REGISTRATION_LOCKED_MESSAGE,
} from "@/data/site";

interface CtaRegisterTriggerProps {
  readonly label: string;
}

export function CtaRegisterTrigger({ label }: CtaRegisterTriggerProps) {
  const { isRegistrationLive, openRegistration } = useSiteExperience();

  return (
    <button
      type="button"
      className="btn light"
      disabled={!isRegistrationLive}
      aria-disabled={!isRegistrationLive ? "true" : undefined}
      title={!isRegistrationLive ? REGISTRATION_LOCKED_MESSAGE : undefined}
      onClick={isRegistrationLive ? openRegistration : undefined}
      data-open-registration
    >
      {isRegistrationLive ? (
        <>
          {label} <ArrowUpRightIcon />
        </>
      ) : (
        REGISTRATION_LOCKED_CTA_LABEL
      )}
    </button>
  );
}

