export type GraphicsTier = "high" | "balanced" | "constrained";
export type GraphicsPreference = "auto" | "standard" | "lite";
export type GraphicsDowngradeReason =
  | "webgl-limits"
  | "context-lost"
  | "frame-p95"
  | "shader-fallback";

export const GRAPHICS_PREF_STORAGE_KEY = "inspiher-graphics-pref";

function isValidGraphicsPreference(value: string | null): value is GraphicsPreference {
  return value === "auto" || value === "standard" || value === "lite";
}

export function readStoredGraphicsPreference(): GraphicsPreference {
  try {
    if (typeof window === "undefined") return "auto";
    const stored = window.localStorage.getItem(GRAPHICS_PREF_STORAGE_KEY);
    return isValidGraphicsPreference(stored) ? stored : "auto";
  } catch {
    return "auto";
  }
}

export function writeStoredGraphicsPreference(pref: GraphicsPreference): void {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(GRAPHICS_PREF_STORAGE_KEY, pref);
  } catch {
    // Ignore storage quota / private-mode errors safely.
  }
}

export function detectInitialGraphicsTier(options: {
  isTouchOrMobile: boolean;
  isReducedMotion: boolean;
}): GraphicsTier {
  const { isTouchOrMobile, isReducedMotion } = options;
  if (isReducedMotion) return "constrained";

  if (typeof navigator === "undefined") {
    return isTouchOrMobile ? "balanced" : "high";
  }

  const mem = (navigator as { deviceMemory?: number }).deviceMemory;
  const cores = navigator.hardwareConcurrency || 4;

  if (typeof mem === "number" && mem <= 2) {
    return "constrained";
  }

  if (isTouchOrMobile && cores <= 2) {
    return "constrained";
  }

  if (isTouchOrMobile) {
    if (typeof mem === "number" && mem >= 6 && cores >= 6) {
      return "high";
    }
    return "balanced";
  }

  if (typeof mem === "number" && mem <= 2 && cores <= 2) {
    return "constrained";
  }

  return "high";
}

export function resolveEffectiveGraphicsTier(
  pref: GraphicsPreference,
  detected: GraphicsTier,
  runtimeDowngraded: boolean,
  isTouchOrMobile: boolean,
  isReducedMotion: boolean
): GraphicsTier {
  if (isReducedMotion) return "constrained";
  if (pref === "lite") return "constrained";
  if (pref === "standard") {
    return runtimeDowngraded ? "constrained" : isTouchOrMobile ? "balanced" : "high";
  }
  return runtimeDowngraded ? "constrained" : detected;
}

export function cycleGraphicsPreference(current: GraphicsPreference): GraphicsPreference {
  if (current === "auto") return "standard";
  if (current === "standard") return "lite";
  return "auto";
}

export function getGraphicsPreferenceLabel(pref: GraphicsPreference): string {
  if (pref === "standard") return "GFX: STD";
  if (pref === "lite") return "GFX: LITE";
  return "GFX: AUTO";
}

