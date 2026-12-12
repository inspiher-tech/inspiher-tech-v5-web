"use client";

import type { ReactNode } from "react";
import { useSiteExperience } from "./SiteExperienceProvider";

export function MainShell({ children }: { children: ReactNode }) {
  const { isOverlayBlockingContent } = useSiteExperience();

  return <main inert={isOverlayBlockingContent}>{children}</main>;
}

