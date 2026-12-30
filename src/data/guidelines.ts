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
  eyebrowMeta: "DELEGATE HANDBOOK",
  imageSrc: "/images/violet-dragon.jpg",
  imageAlt: "Violet mechanical dragon",
  imageWidth: 696,
  imageHeight: 994,
  titleLead: "Make it think.",
  titleEm: "Make it matter.",
  rules: [
    "Workshops (InspiHER{AgentXplore}) are open to male & female STEM/IT undergraduates; competition phases are open exclusively to female STEM/IT undergraduates.",
    "Each competition team must have 2 or 3 female undergraduates from the same university with one team leader (one team only; no member changes after confirmation).",
    "Finalist teams will be selected based on their performance in the competition tasks and online quizzes conducted during the earlier phases.",
    "Submit only work produced by your own team and use permitted AI tools, frameworks, and APIs strictly as announced per phase.",
    "Practice responsible AI: protect sensitive data, prioritise safety and sustainability, and maintain human oversight over critical actions.",
    "Be punctual, follow SLTC campus and committee rules, and bring laptops, chargers, and required gear for Phase 3 at FF8 Hall.",
  ],
  disabledCtaLabel: "Delegate book coming soon",
};
