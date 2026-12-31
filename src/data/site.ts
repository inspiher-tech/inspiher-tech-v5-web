import type { SiteConfig } from "@/types/site";

/**
 * Authoritative registration opening timestamp (Asia/Colombo, UTC+05:30).
 */
export const REGISTRATION_OPEN_AT = "2026-12-31T20:00:00+05:30";
export const REGISTRATION_OPEN_AT_MS = Date.parse(REGISTRATION_OPEN_AT);

export const REGISTRATION_CLOSE_AT = "2027-01-07T23:59:59+05:30";
export const REGISTRATION_CLOSE_AT_MS = Date.parse(REGISTRATION_CLOSE_AT);

export type RegistrationWindowState = "upcoming" | "open" | "closed";

/**
 * Emergency manual kill-switch. Keep `true` for normal scheduled auto-open at
 * `REGISTRATION_OPEN_AT`; set to `false` only to force-lock registrations manually.
 */
export const REGISTRATION_OPEN = true;

export const REGISTRATION_LOCKED_NAV_LABEL = "Opening Soon";
export const REGISTRATION_LOCKED_CTA_LABEL = "Opens 31 Dec · 8:00 PM SLST";
export const REGISTRATION_LOCKED_MESSAGE =
  "Registrations open on 31 Dec 2026 at 8:00 PM SLST (UTC+05:30).";

export const REGISTRATION_CLOSED_NAV_LABEL = "Closed";
export const REGISTRATION_CLOSED_CTA_LABEL = "Registrations Closed";
export const REGISTRATION_CLOSED_MESSAGE =
  "Registrations closed on 7 Jan 2027 at 11:59 PM SLST (UTC+05:30).";

export function getRegistrationWindowStateAt(
  nowMs: number
): RegistrationWindowState {
  if (
    !Number.isFinite(nowMs) ||
    !Number.isFinite(REGISTRATION_OPEN_AT_MS) ||
    !Number.isFinite(REGISTRATION_CLOSE_AT_MS)
  ) {
    return "upcoming";
  }
  if (nowMs > REGISTRATION_CLOSE_AT_MS) {
    return "closed";
  }
  if (!REGISTRATION_OPEN || nowMs < REGISTRATION_OPEN_AT_MS) {
    return "upcoming";
  }
  return "open";
}

export function isRegistrationOpenAt(nowMs: number): boolean {
  return getRegistrationWindowStateAt(nowMs) === "open";
}

export const SITE_CONFIG: SiteConfig = {
  title: "InspiHER{Tech} V5.0 — Code the unwritten",
  tagline: "An Agentic AI coding competition for female undergraduates, organized by IEEE WIE SLTC.",
  motto: "HEARTEN · EMPOWER · REINFORCE",
  logoSrc: "/images/inspiher-logo.webp",
  logoAlt: "InspiHER{Tech}",
  skipLabel: "Skip to content",
  skipHref: "#about",
  registerCta: {
    label: "Register Now",
    href: "#registration",
  },
  navLinks: [
    { label: "Home", href: "#home" },
    { label: "About", href: "#about" },
    { label: "Roadmap", href: "#roadmap" },
    { label: "Guideline", href: "#guideline" },
    { label: "Sponsors & Partners", href: "#sponsors" },
    { label: "Registration", href: "#registration" },
    { label: "FAQ", href: "#faq" },
    { label: "Contact Us", href: "#contact" },
  ],
  mobileTabs: [
    { label: "Home", href: "#home", icon: "home" },
    { label: "About", href: "#about", icon: "about" },
    { label: "Roadmap", href: "#roadmap", icon: "roadmap" },
    { label: "FAQ", href: "#faq", icon: "faq" },
  ],
  footerDescription:
    "An Agentic AI coding competition by the IEEE WIE Student Branch Affinity Group of SLTC.",
  footerDisclaimer: "The character and her voice are AI-generated.",
  footerAddressLines: [
    "SLTC Premises",
    "Padukka, Sri Lanka",
  ],
  footerEmail: "sltcieeewie@gmail.com",
  megaWordmark: "InspiHER",
  copyright: "© 2026 InspiHER{Tech} V5.0 · IEEE WIE Student Branch Affinity Group of SLTC",
  legalLinks: [
    { label: "Privacy policy", href: "#privacy" },
  ],
};

