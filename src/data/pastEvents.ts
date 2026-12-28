/**
 * Past Events Legacy Gallery — Drop-In Photo Config
 * -------------------------------------------------
 * To replace any placeholder with a real Facebook / event photo, save the image inside:
 *   public/images/past-events/
 *
 * Expected filenames (.webp preferred; .jpg, .jpeg, and .png with the same basename are auto-detected):
 *   1. v4-finals.webp      — InspiHER{Tech} V4.0 (2025) — Grand Finals & Pitching
 *   2. v4-winners.webp     — InspiHER{Tech} V4.0 (2025) — Champions on Stage
 *   3. v4-workshops.webp   — InspiHER{Tech} V4.0 (2025) — Pre-Hackathon Workshops
 *   4. v3-hackathon.webp   — InspiHER{Tech} V3.0 (2024) — 24-Hour Build Sprint
 *   5. v3-winners.webp     — InspiHER{Tech} V3.0 (2024) — Awarding Top Innovators
 *   6. v2-finals.webp      — InspiHER{Tech} V2.0 (2023) — Finals at SLTC Campus
 *   7. v2-community.webp   — InspiHER{Tech} V2.0 (2023) — Community & Mentorship
 *   8. v1-inaugural.webp   — InspiHER{Tech} V1.0 (2022) — Inaugural Edition Launch
 *
 * Recommended size: 16:10 landscape (e.g. 1280x800 or 1600x1000).
 * Missing files automatically render a styled dark-violet archive placeholder with zero 404 errors.
 */

export interface PastEventItem {
  readonly id: string;
  readonly edition: string;
  readonly shortEdition: string;
  readonly year: string;
  readonly caption: string;
  readonly imageSrc: string;
  readonly alt: string;
}

export interface ResolvedPastEventItem extends PastEventItem {
  readonly hasImage: boolean;
  readonly resolvedSrc: string | null;
}

export interface PastEventsMeta {
  readonly id: string;
  readonly badge: string;
  readonly eyebrowMeta: string;
  readonly titleLead: string;
  readonly titleEm: string;
  readonly subtitle: string;
}

export const PAST_EVENTS_META: PastEventsMeta = {
  id: "past-events",
  badge: "Legacy",
  eyebrowMeta: "PREVIOUS EDITIONS",
  titleLead: "Past",
  titleEm: "events.",
  subtitle: "Moments from previous InspiHER{Tech} competitions.",
};

export const PAST_EVENTS_ITEMS: readonly PastEventItem[] = [
  {
    id: "v4-finals",
    edition: "InspiHER{Tech} V4.0",
    shortEdition: "V4.0",
    year: "2025",
    caption: "Grand Finals & Pitching",
    imageSrc: "/images/past-events/v4-finals.webp",
    alt: "InspiHER{Tech} V4.0 grand finals pitching session",
  },
  {
    id: "v4-winners",
    edition: "InspiHER{Tech} V4.0",
    shortEdition: "V4.0",
    year: "2025",
    caption: "Champions on Stage",
    imageSrc: "/images/past-events/v4-winners.webp",
    alt: "InspiHER{Tech} V4.0 winning teams on stage",
  },
  {
    id: "v4-workshops",
    edition: "InspiHER{Tech} V4.0",
    shortEdition: "V4.0",
    year: "2025",
    caption: "Pre-Hackathon Workshops",
    imageSrc: "/images/past-events/v4-workshops.webp",
    alt: "InspiHER{Tech} V4.0 pre-hackathon workshops",
  },
  {
    id: "v3-hackathon",
    edition: "InspiHER{Tech} V3.0",
    shortEdition: "V3.0",
    year: "2024",
    caption: "24-Hour Build Sprint",
    imageSrc: "/images/past-events/v3-hackathon.webp",
    alt: "InspiHER{Tech} V3.0 24-hour hackathon build sprint",
  },
  {
    id: "v3-winners",
    edition: "InspiHER{Tech} V3.0",
    shortEdition: "V3.0",
    year: "2024",
    caption: "Awarding Top Innovators",
    imageSrc: "/images/past-events/v3-winners.webp",
    alt: "InspiHER{Tech} V3.0 award ceremony for top innovators",
  },
  {
    id: "v2-finals",
    edition: "InspiHER{Tech} V2.0",
    shortEdition: "V2.0",
    year: "2023",
    caption: "Finals at SLTC Campus",
    imageSrc: "/images/past-events/v2-finals.webp",
    alt: "InspiHER{Tech} V2.0 finals at SLTC campus",
  },
  {
    id: "v2-community",
    edition: "InspiHER{Tech} V2.0",
    shortEdition: "V2.0",
    year: "2023",
    caption: "Community & Mentorship",
    imageSrc: "/images/past-events/v2-community.webp",
    alt: "InspiHER{Tech} V2.0 delegates and mentors",
  },
  {
    id: "v1-inaugural",
    edition: "InspiHER{Tech} V1.0",
    shortEdition: "V1.0",
    year: "2022",
    caption: "Inaugural Edition Launch",
    imageSrc: "/images/past-events/v1-inaugural.webp",
    alt: "InspiHER{Tech} V1.0 inaugural launch",
  },
];

