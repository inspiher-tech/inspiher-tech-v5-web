import type { AboutData } from "@/types/site";

export const ABOUT_DATA: AboutData = {
  id: "about",
  badge: "About",
  eyebrowMeta: "PROJECT OVERVIEW",
  titleLead: "Empowering women",
  titleEm: "through tech.",
  lead: "InspiHER{Tech} V5.0, organized by the IEEE WIE Student Branch Affinity Group of SLTC, continues its mission to empower and inspire female undergraduates in STEM and IT fields. The program focuses on enhancing participants’ technical knowledge, problem-solving abilities, and creativity through interactive learning experiences.",
  roadmapLink: {
    label: "See the roadmap",
    href: "#roadmap",
  },
  stats: [
    { count: 7, formatted: "07", label: "Milestones" },
    { count: 3, formatted: "03", label: "Phases" },
    { count: 1, formatted: "01", label: "Final hackathon" },
  ],
  focusCards: [
    {
      index: 0,
      icon: "learning",
      label: "Learning focus",
      description:
        "It also encourages collaboration, confidence building, and awareness of Machine Learning concepts, preparing young women to take on future challenges in the tech industry.",
    },
    {
      index: 1,
      icon: "code",
      label: "Hackathon challenge",
      description:
        "This project focuses on developing a clean and efficient solution to a HackerRank-style problem as part of our hackathon participation. We aim to analyze the question carefully, design an optimized algorithm, and implement it using clear and structured code.",
    },
  ],
  objectivesLabel: "Event objectives",
  objectivesHeading: "What we aim to achieve",
  objectives: [
    "To analyze the Hackerrank problem accurately and understand all constraints and requirements.",
    "To design and implement an efficient algorithm that solves the problem optimally.",
    "To demonstrate teamwork and problem-solving skills by delivering a clean, correct, and timely solution.",
  ],
  audienceLabel: "Target audience",
  audienceHeading: "Female undergraduates in STEM and IT fields.",
  audienceChips: ["STEM", "IT", "Engineering", "Computer Science"],
  dockBgWord: "V5.0",
};

