import type { EmphasisRule } from "@/components/sections/RichText";
import type { FaqData } from "@/types/site";
import {
  EVENT_FINAL_VENUE,
  EVENT_PRIZES,
  FAQ_TIMELINE_LINES,
} from "./eventConfig";

const PRIZE_LABELS = EVENT_PRIZES.map((p) => `${p.place} (${p.amount})`);
const PRIZE_TEXT =
  PRIZE_LABELS.length > 1
    ? `${PRIZE_LABELS.slice(0, -1).join(", ")} and ${PRIZE_LABELS[PRIZE_LABELS.length - 1]}`
    : (PRIZE_LABELS[0] ?? "");

export const FAQ_EMPHASIS_RULES: readonly EmphasisRule[] = [
  { phrase: "InspiHER{Tech} V5.0", tone: "strong" },
  { phrase: "“Agentic AI for Sustainability”", tone: "accent" },
  { phrase: "waste management", tone: "em" },
  { phrase: "energy conservation", tone: "em" },
  { phrase: "sustainable agriculture", tone: "em" },
  { phrase: "climate action", tone: "em" },
  { phrase: "resource management", tone: "em" },
  { phrase: "InspiHER{AgentXplore}", tone: "strong" },
  { phrase: "male and female undergraduates in STEM and IT", tone: "strong" },
  { phrase: "female undergraduates in STEM and IT", tone: "strong" },
  { phrase: "teams of three students", tone: "strong" },
  { phrase: "same university", tone: "em" },
  { phrase: "no member changes", tone: "em" },
  { phrase: "Registrations:", tone: "strong" },
  { phrase: "AgentXplore Workshops:", tone: "strong" },
  { phrase: "Phase 1 (Agent Forge):", tone: "strong" },
  { phrase: "Phase 2 (AgentPulse):", tone: "strong" },
  { phrase: "Phase 3 (Agentrix):", tone: "strong" },
  { phrase: "Roadmap", tone: "em" },
  { phrase: "Phase 1 (InspiHER{Agent Forge})", tone: "strong" },
  { phrase: "Phase 2 (InspiHER{AgentPulse})", tone: "strong" },
  { phrase: "Phase 3 (InspiHER{Agentrix})", tone: "strong" },
  { phrase: "to be announced", tone: "em" },
  ...EVENT_PRIZES.map(
    (p): EmphasisRule => ({
      phrase: `${p.place} (${p.amount})`,
      tone: "strong",
    })
  ),
  { phrase: EVENT_FINAL_VENUE, tone: "em" },
  { phrase: "laptops, chargers", tone: "strong" },
  { phrase: "Every participant", tone: "strong" },
  { phrase: "certificate", tone: "em" },
  { phrase: "Finalist teams", tone: "strong" },
  { phrase: "selected", tone: "strong" },
  { phrase: "competition tasks and online quizzes", tone: "strong" },
];

export const FAQ_DATA: FaqData = {
  id: "faq",
  badge: "FAQ",
  eyebrowMeta: "DELEGATE HANDBOOK",
  titleLead: "Before you",
  titleEm: "dive in.",
  items: [
    {
      question: "What is InspiHER{Tech} V5.0 focused on?",
      answer:
        "InspiHER{Tech} V5.0 centres on “Agentic AI for Sustainability”. Participants learn how intelligent AI agents operate and apply them to real-world sustainability areas including waste management, energy conservation, sustainable agriculture, climate action, and resource management, grounded in responsible AI, safety, privacy, and human oversight.",
      defaultOpen: true,
    },
    {
      question: "Who is eligible to join workshops and competition phases?",
      answerLines: [
        "The InspiHER{AgentXplore} workshop series is open to both male and female undergraduates in STEM and IT. Competition phases are open exclusively to female undergraduates in STEM and IT, competing in teams of three students from the same university (with one designated team leader, one team per participant, and no member changes after registration confirmation).",
        "Finalist teams will be selected based on their performance in the competition tasks and online quizzes conducted during the earlier phases.",
      ],
    },
    {
      question: "How is the programme structured across phases?",
      answerLines: FAQ_TIMELINE_LINES,
    },
    {
      question: "What are the Phase 1 submission details and Phase 2 quiz format?",
      answerLines: [
        "For Phase 1 (InspiHER{Agent Forge}), exact challenge details, submission platform, schedule, judging criteria, and shortlisted team count are to be announced.",
        "For Phase 2 (InspiHER{AgentPulse}), the quiz covers algorithmic thinking, logical reasoning, mathematical aptitude, and AI-driven decision-making, the exact quiz platform and format are to be announced.",
        "Finalist teams will be selected based on their performance in the competition tasks and online quizzes conducted during the earlier phases. Check the Roadmap for the latest deadlines.",
      ],
    },
    {
      question: "What are the prizes and what should finalists bring?",
      answerLines: [
        `Cash prizes are awarded to ${PRIZE_TEXT}.`,
        `Delegates shortlisted for Phase 3 (InspiHER{Agentrix}) at ${EVENT_FINAL_VENUE} must bring their own laptops, chargers, and any required equipment.`,
        "Every participant will be awarded a certificate in recognition of their participation in InspiHER{Tech} V5.0.",
      ],
    },
  ],
};
