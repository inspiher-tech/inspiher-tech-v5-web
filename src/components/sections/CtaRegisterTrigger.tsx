"use client";

import { ArrowUpRightIcon } from "@/components/layout/Icons";
import { useSiteExperience } from "@/components/layout/SiteExperienceProvider";

interface CtaRegisterTriggerProps {
  readonly label: string;
}

export function CtaRegisterTrigger({ label }: CtaRegisterTriggerProps) {
  const { openRegistration } = useSiteExperience();

  return (
    <button
      type="button"
      className="btn light"
      onClick={openRegistration}
      data-open-registration
    >
      {label} <ArrowUpRightIcon />
    </button>
  );
}

