import type { FaqData } from "@/types/site";

export const FAQ_DATA: FaqData = {
  id: "faq",
  badge: "FAQ",
  eyebrowMeta: "COMMON QUESTIONS",
  titleLead: "Before you",
  titleEm: "dive in.",
  items: [
    {
      question: "What is an Agentic AI coding competition?",
      answer:
        "It’s a coding competition focused on AI systems that can plan and take steps toward a goal. The challenge details and rules will be shared before registration.",
      defaultOpen: true,
    },
    {
      question: "How is the event structured?",
      answer:
        "The program runs in stages: promotions and registration, two workshops, a preliminary competition, a webinar, an online quiz and a final hackathon. Dates are listed in the roadmap above.",
    },
    {
      question: "Who can participate?",
      answer:
        "The competition is open to all female undergraduates in STEM and IT fields. Team requirements will be announced with the guidelines.",
    },
    {
      question: "When does registration open?",
      answer:
        "Registration details are coming soon. For questions, email inspiher.tech@sltc.edu.lk.",
    },
  ],
};

