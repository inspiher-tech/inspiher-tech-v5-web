import type { SiteConfig } from "@/types/site";

/**
 * Master switch for public team registrations.
 * Flip to `true` (and set the final opening time in `src/data/eventConfig.ts`) to unlock live signups.
 */
export const REGISTRATION_OPEN = false;

export const REGISTRATION_LOCKED_NAV_LABEL = "Opening Tomorrow";
export const REGISTRATION_LOCKED_CTA_LABEL = "Registrations Open Tomorrow";
export const REGISTRATION_OPENING_TIME_LABEL = "TBA";
export const REGISTRATION_LOCKED_MESSAGE =
  "Registrations are currently locked and will open on 31 Dec 2026 (time TBA).";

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
  footerEmail: "insphiersltc@gmail.com",
  megaWordmark: "InspiHER",
  copyright: "© 2026 InspiHER{Tech} V5.0 · IEEE WIE Student Branch Affinity Group of SLTC",
  legalLinks: [
    { label: "Privacy policy", href: "#privacy" },
  ],
};

