import type { SiteConfig } from "@/types/site";

export const SITE_CONFIG: SiteConfig = {
  title: "InspiHER{Tech} V5.0 — Code the unwritten",
  tagline: "An Agentic AI coding competition for female undergraduates, organized by IEEE WIE SLTC.",
  motto: "HEARTEN · EMPOWER · REINFORCE",
  logoSrc: "/images/inspiher-logo.png",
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
    "Sri Lanka Technological Campus",
    "Padukka, Sri Lanka",
    "inspiher.tech@sltc.edu.lk",
  ],
  footerEmail: "inspiher.tech@sltc.edu.lk",
  megaWordmark: "InspiHER",
  copyright: "© 2026 InspiHER{Tech} V5.0 · IEEE WIE Student Branch Affinity Group of SLTC",
  legalLinks: [
    { label: "Privacy policy", href: "#privacy" },
    { label: "Credits", href: "#credits" },
  ],
};

