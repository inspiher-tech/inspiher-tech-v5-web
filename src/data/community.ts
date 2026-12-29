import type { CtaData, MarqueeData, PartnerData } from "@/types/site";
import { EVENT_FINAL_DATE_LABEL } from "./eventConfig";

export const MARQUEE_DATA: MarqueeData = {
  items: [
    "Hearten",
    "Empower",
    "Reinforce",
    "Agentic AI",
    EVENT_FINAL_DATE_LABEL,
    "SLTC, Padukka",
  ],
  repeatCount: 4,
};

export const PARTNER_DATA: PartnerData = {
  id: "sponsors",
  badge: "Community",
  eyebrowMeta: "SPONSORS & PARTNERS",
  titleLead: "Build the future",
  titleEm: "with us.",
  lead: "Connect your organization with emerging builders and the next generation of Agentic AI innovators.",
  braceSymbol: "{ }",
  cardLabel: "Partner with us",
  cardHeading: "Put your brand beside the next generation of builders.",
  cardDescription:
    "Support an inclusive Agentic AI competition and connect your organization with emerging technology talent.",
  sponsorCtaLabel: "Become a sponsor",
  sponsorMailHref:
    "mailto:insphiersltc@gmail.com?subject=Sponsorship%20-%20InspiHER%20Tech%20V5.0",
  contactLead: "Or write to",
  contactEmail: "insphiersltc@gmail.com",
};

export const CTA_DATA: CtaData = {
  id: "registration",
  runningText: "YOUR MOVE, BUILDER. YOUR MOVE, BUILDER.",
  label: "Your move, builder",
  titleLead: "The future is",
  titleEm: "waiting on you.",
  lead: "Get ready to explore Agentic AI, meet fellow builders, and make something that moves the world forward.",
  disabledButtonLabel: "Registration opens soon",
};

