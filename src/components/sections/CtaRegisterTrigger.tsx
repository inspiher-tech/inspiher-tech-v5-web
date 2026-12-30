"use client";

import { ArrowUpRightIcon } from "@/components/layout/Icons";
import { useSiteExperience } from "@/components/layout/SiteExperienceProvider";
import {
  REGISTRATION_LOCKED_CTA_LABEL,
  REGISTRATION_OPEN,
} from "@/data/site";

interface CtaRegisterTriggerProps {
  readonly label: string;
}

export function CtaRegisterTrigger({ label }: CtaRegisterTriggerProps) {
  const { openRegistration } = useSiteExperience();

  return (
    <button
      type="button"
      className="btn light"
      disabled={!REGISTRATION_OPEN}
      aria-disabled={!REGISTRATION_OPEN ? "true" : undefined}
      title={
        !REGISTRATION_OPEN
          ? "Registrations open on 31 Dec 2026 (time TBA)"
          : undefined
      }
      onClick={REGISTRATION_OPEN ? openRegistration : undefined}
      data-open-registration
    >
      {REGISTRATION_OPEN ? (
        <>
          {label} <ArrowUpRightIcon />
        </>
      ) : (
        REGISTRATION_LOCKED_CTA_LABEL
      )}
    </button>
  );
}

