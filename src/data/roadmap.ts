import type { RoadmapData } from "@/types/site";

export const ROADMAP_DATA: RoadmapData = {
  id: "roadmap",
  badge: "Roadmap",
  eyebrowMeta: "LEARN. BUILD. PRESENT.",
  dockBgWord: "2027",
  titleLead: "Learn together.",
  titleEm: "Build what matters.",
  lead: "Learn, experiment, then bring your ideas to the room. The journey runs from registration and workshops through the competition phases to a final hackathon.",
  steps: [
    {
      index: 0,
      numberLabel: "01",
      category: "SIGN-UP",
      untilIso: "2026-12-20T00:00:00+05:30",
      title: "Registrations",
      description:
        "Registrations open for female undergraduates in STEM and IT fields. Bring your team and sign up.",
      facts: [
        { label: "DATES", value: "20 – 30 Dec 2026", dateTime: "2026-12-20" },
        { label: "DAYS", value: "Sun – Wed · 11 days" },
      ],
      askEmailHref: "mailto:inspiher.tech@sltc.edu.lk?subject=Roadmap%20-%20Registrations",
      askLabel: "Ask a question",
    },
    {
      index: 1,
      numberLabel: "02",
      category: "WORKSHOP",
      untilIso: "2027-01-08T00:00:00+05:30",
      title: "Workshop 01",
      description: "The first workshop builds the foundations you need for Agentic AI.",
      facts: [
        { label: "DATE", value: "8 Jan 2027", dateTime: "2027-01-08" },
        { label: "DAY", value: "Fri" },
      ],
      askEmailHref: "mailto:inspiher.tech@sltc.edu.lk?subject=Roadmap%20-%20Workshop%2001",
      askLabel: "Ask a question",
    },
    {
      index: 2,
      numberLabel: "03",
      category: "WORKSHOP",
      untilIso: "2027-01-11T00:00:00+05:30",
      title: "Workshop 02",
      description: "A second workshop to deepen your skills before the competition begins.",
      facts: [
        { label: "DATE", value: "11 Jan 2027", dateTime: "2027-01-11" },
        { label: "DAY", value: "Mon" },
      ],
      askEmailHref: "mailto:inspiher.tech@sltc.edu.lk?subject=Roadmap%20-%20Workshop%2002",
      askLabel: "Ask a question",
    },
    {
      index: 3,
      numberLabel: "04",
      category: "COMPETITION · PHASE 01",
      untilIso: "2027-01-12T00:00:00+05:30",
      title: "Preliminary competition",
      description: "Solve the challenge with your team and put your skills to work.",
      facts: [
        { label: "DATES", value: "12 – 22 Jan 2027", dateTime: "2027-01-12" },
        { label: "DAYS", value: "Tue – Fri · 11 days" },
      ],
      askEmailHref:
        "mailto:inspiher.tech@sltc.edu.lk?subject=Roadmap%20-%20Preliminary%20competition",
      askLabel: "Ask a question",
    },
    {
      index: 4,
      numberLabel: "05",
      category: "WEBINAR",
      untilIso: "2027-01-30T00:00:00+05:30",
      title: "Webinar",
      description:
        "A live webinar to connect with the community and prepare for what comes next.",
      facts: [
        { label: "DATE", value: "30 Jan 2027", dateTime: "2027-01-30" },
        { label: "DAY", value: "Sat" },
      ],
      askEmailHref: "mailto:inspiher.tech@sltc.edu.lk?subject=Roadmap%20-%20Webinar",
      askLabel: "Ask a question",
    },
    {
      index: 5,
      numberLabel: "06",
      category: "QUIZ · PHASE 02",
      untilIso: "2027-02-01T00:00:00+05:30",
      title: "Online quiz",
      description: "An online quiz that tests what you have learned along the way.",
      facts: [
        { label: "DATE", value: "1 Feb 2027", dateTime: "2027-02-01" },
        { label: "DAY", value: "Mon" },
      ],
      askEmailHref: "mailto:inspiher.tech@sltc.edu.lk?subject=Roadmap%20-%20Online%20quiz",
      askLabel: "Ask a question",
    },
    {
      index: 6,
      numberLabel: "07",
      category: "FINAL · PHASE 03",
      untilIso: "2027-02-13T00:00:00+05:30",
      title: "Hackathon",
      description: "The final stage. Build an Agentic AI solution and bring it to life.",
      facts: [
        { label: "DATE", value: "13 Feb 2027", dateTime: "2027-02-13" },
        { label: "DAY", value: "Sat" },
      ],
      askEmailHref: "mailto:inspiher.tech@sltc.edu.lk?subject=Roadmap%20-%20Hackathon",
      askLabel: "Ask a question",
    },
  ],
};

