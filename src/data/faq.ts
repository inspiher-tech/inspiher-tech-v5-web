import type { FaqData } from "@/types/site";
import {
  EVENT_FINAL_VENUE,
  EVENT_PHASE1_DEADLINE_LONG,
  EVENT_PRIZES,
  FAQ_TIMELINE_LINES,
} from "./eventConfig";

const PRIZE_TEXT = EVENT_PRIZES.map((p) => `${p.place} (${p.amount})`).join(", ");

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
      answer:
        "The InspiHER{AgentXplore} workshop series is open to both male and female undergraduates in STEM and IT. All three competition phases are open exclusively to female undergraduates in STEM and IT, competing in teams of three students from the same university (with one designated team leader, one team per participant, and no member changes after registration confirmation).",
    },
    {
      question: "How is the programme structured across phases?",
      answerLines: FAQ_TIMELINE_LINES,
    },
    {
      question: "What are the Phase 1 submission details and Phase 2 quiz format?",
      answer: `For Phase 1 (InspiHER{Agent Forge}), submissions close on ${EVENT_PHASE1_DEADLINE_LONG}. Exact submission time, submission requirements, judging criteria, and shortlisted team count: To be announced. For Phase 2 (InspiHER{AgentPulse}), the quiz covers algorithmic thinking, logical reasoning, mathematical aptitude, and AI-driven decision-making. Exact quiz format: To be announced.`,
    },
    {
      question: "What are the prizes and what should finalists bring?",
      answer: `Cash prizes are awarded to ${PRIZE_TEXT}. Delegates shortlisted for Phase 3 (InspiHER{Agentrix}) at ${EVENT_FINAL_VENUE} must bring their own laptops, chargers, and any required equipment.`,
    },
  ],
};
