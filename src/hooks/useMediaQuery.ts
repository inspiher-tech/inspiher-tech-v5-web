"use client";

import { useEffect, useState } from "react";

export const WIDE_JOURNEY_QUERY =
  "(min-width:1000px) and (min-aspect-ratio:6/5) and (min-height:520px)";
export const COMPACT_NAV_QUERY = "(max-width: 1239px)";
export const PORTRAIT_PHONE_QUERY = "(max-aspect-ratio:6/5)";
export const TOUCH_OR_MOBILE_QUERY = "(max-width: 1024px), (pointer: coarse)";
export const MOBILE_FLOW_QUERY = "(max-width: 768px), (pointer: coarse)";
export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
export const FINE_POINTER_QUERY = "(pointer: fine)";

export function useMediaQuery(query: string, defaultValue = false): boolean {
  const [matches, setMatches] = useState<boolean>(defaultValue);

  useEffect(() => {
    const mql = window.matchMedia(query);
    const update = () => setMatches(mql.matches);
    update();

    mql.addEventListener("change", update);
    return () => mql.removeEventListener("change", update);
  }, [query]);

  return matches;
}

