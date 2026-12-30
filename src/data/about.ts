import type { EmphasisRule } from "@/components/sections/RichText";
import type { AboutData } from "@/types/site";
import { EVENT_MILESTONES, EVENT_PRIZES } from "./eventConfig";

const MILESTONE_COUNT = EVENT_MILESTONES.length;
const PRIZE_SUMMARY = EVENT_PRIZES.map((p) => `${p.amount} (${p.place})`).join(", ");

export const ABOUT_LEAD_RULES: readonly EmphasisRule[] = [
  { phrase: "InspiHER{Tech} V5.0", tone: "strong" },
  {
    phrase: "IEEE Women in Engineering (WIE) Student Branch Affinity Group of SLTC",
    tone: "strong",
  },
  { phrase: "“Agentic AI for Sustainability”", tone: "accent" },
  { phrase: "Finalist teams", tone: "strong" },
  { phrase: "selected", tone: "strong" },
  { phrase: "competition tasks and online quizzes", tone: "strong" },
];

export const ABOUT_FOCUS_RULES: readonly EmphasisRule[] = [
  { phrase: "AI agents", tone: "strong" },
  { phrase: "waste management", tone: "em" },
  { phrase: "energy conservation", tone: "em" },
  { phrase: "sustainable agriculture", tone: "em" },
  { phrase: "climate action", tone: "em" },
  { phrase: "resource management", tone: "em" },
  ...EVENT_PRIZES.map(
    (p): EmphasisRule => ({
      phrase: `${p.amount} (${p.place})`,
      tone: "strong",
    })
  ),
  { phrase: "Agentic AI solutions", tone: "em" },
];

export const ABOUT_DATA: AboutData = {
  id: "about",
  badge: "About",
  eyebrowMeta: "AGENTIC AI FOR SUSTAINABILITY",
  titleLead: "Empowering women",
  titleEm: "through tech.",
  lead: "InspiHER{Tech} V5.0 is the flagship initiative of the IEEE Women in Engineering (WIE) Student Branch Affinity Group of SLTC. Centred on the theme “Agentic AI for Sustainability”, it brings together learning, innovation, and practical problem-solving to explore how intelligent AI agents contribute to a more sustainable future. Finalist teams will be selected based on their performance in the competition tasks and online quizzes conducted during the earlier phases.",
  roadmapLink: {
    label: "See the roadmap",
    href: "#roadmap",
  },
  stats: [
    {
      count: MILESTONE_COUNT,
      formatted: String(MILESTONE_COUNT).padStart(2, "0"),
      label: "Milestones",
    },
    { count: 3, formatted: "03", label: "Competition phases" },
    { count: 1, formatted: "01", label: "Final hackathon" },
  ],
  focusCards: [
    {
      index: 0,
      icon: "learning",
      label: "Theme & focus areas",
      description:
        "Participants build, test, and refine AI agents for real-world sustainability challenges across waste management, energy conservation, sustainable agriculture, climate action, and resource management.",
    },
    {
      index: 1,
      icon: "code",
      label: "Prizes & recognition",
      description: `Top teams win ${PRIZE_SUMMARY} for technical ability, creativity, problem-solving, and impactful Agentic AI solutions.`,
    },
  ],
  objectivesLabel: "What you will gain",
  objectivesHeading: "Skills, impact & responsible AI",
  objectives: [
    "Practical skills in developing, testing, and refining Agentic AI systems through hands-on workshops and phases.",
    "Experience solving sustainability challenges across climate, energy, waste, agriculture, and resource management.",
    "Understanding responsible AI practices covering sustainability, safety, privacy, and human oversight with mentorship and collaboration.",
  ],
  audienceLabel: "Eligibility & teams",
  audienceHeading:
    "Workshops are open to male and female STEM/IT undergraduates; competition phases require teams of 2 or 3 female undergraduates from the same university, with finalist teams selected based on performance in earlier phase tasks and online quizzes.",
  audienceChips: ["STEM", "IT", "Sustainability", "Responsible AI"],
  dockBgWord: "V5.0",
};
