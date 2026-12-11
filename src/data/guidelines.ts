import type { GuidelinesData, StatementData } from "@/types/site";

export const STATEMENT_DATA: StatementData = {
  ariaLabel: "Our question",
  leadText:
    "The most interesting question isn’t what AI can answer. It’s what we can create when we give it",
  highlightText: "the ability to act.",
};

export const GUIDELINES_DATA: GuidelinesData = {
  id: "guideline",
  badge: "Guidelines",
  eyebrowMeta: "HUMAN × MACHINE",
  imageSrc: "/images/violet-dragon.jpg",
  imageAlt: "Violet mechanical dragon",
  imageWidth: 696,
  imageHeight: 994,
  titleLead: "Make it think.",
  titleEm: "Make it matter.",
  rules: [
    "Open to all female undergraduates in STEM and IT fields.",
    "Team collaboration is encouraged and rewarded.",
    "Solutions must be original and properly structured.",
    "Strict timeline adherence for submissions.",
    "Active participation in discussions and Q&A sessions.",
  ],
  importantLabel: "Important",
  importantNote:
    "All participants must adhere to the IEEE code of conduct and maintain a respectful, inclusive environment.",
  disabledCtaLabel: "Delegate book coming soon",
};

