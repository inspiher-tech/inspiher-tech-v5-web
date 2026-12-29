/**
 * Past Events Legacy Gallery — Drop-In Photo Config
 * -------------------------------------------------
 * Images live inside:
 *   public/images/past-events/
 *
 * Current optimized WebP assets:
 *   1. v4-finals.webp     — InspiHER{Tech} V4.0 group photo
 *   2. v4-champions.webp  — InspiHER{Tech} V4.0 champions award photo
 *   3. v4-stage.webp      — InspiHER{Tech} V4.0 stage branding
 *   4. v3-winners.webp    — InspiHER{Tech} V3.0 winners & runners-up
 *   5. v3-community.webp  — InspiHER{Tech} V3.0 group photo
 *   6. v3-awards.webp     — InspiHER{Tech} V3.0 certificate presentation
 *
 * Recommended size: 16:10 landscape (e.g. 1200x750 or 1200x800).
 * Missing files automatically render a styled dark-violet edition placeholder with zero 404 errors.
 */

export interface PastEventItem {
  readonly id: string;
  readonly edition: string;
  readonly shortEdition: string;
  readonly year: string;
  readonly imageSrc: string;
  readonly alt: string;
  readonly objectPosition?: string;
}

export interface ResolvedPastEventItem extends PastEventItem {
  readonly hasImage: boolean;
  readonly resolvedSrc: string | null;
}

export interface PastEventsMeta {
  readonly id: string;
  readonly badge: string;
  readonly titleLead: string;
  readonly titleEm: string;
  readonly subtitle: string;
}

export const PAST_EVENTS_META: PastEventsMeta = {
  id: "past-events",
  badge: "Legacy",
  titleLead: "Past",
  titleEm: "events.",
  subtitle: "Moments from previous InspiHER{Tech} competitions.",
};

export const PAST_EVENTS_ITEMS: readonly PastEventItem[] = [
  {
    id: "v4-finals",
    edition: "InspiHER{Tech} V4.0",
    shortEdition: "V4.0",
    year: "2026",
    imageSrc: "/images/past-events/v4-finals.webp",
    alt: "InspiHER{Tech} V4.0 delegates and organising committee group photo",
    objectPosition: "50% 48%",
  },
  {
    id: "v4-champions",
    edition: "InspiHER{Tech} V4.0",
    shortEdition: "V4.0",
    year: "2026",
    imageSrc: "/images/past-events/v4-champions.webp",
    alt: "InspiHER{Tech} V4.0 champions receiving the LKR 60,000 cash prize",
    objectPosition: "50% 18%",
  },
  {
    id: "v4-stage",
    edition: "InspiHER{Tech} V4.0",
    shortEdition: "V4.0",
    year: "2026",
    imageSrc: "/images/past-events/v4-stage.webp",
    alt: "InspiHER{Tech} V4.0 illuminated stage branding",
    objectPosition: "50% 42%",
  },
  {
    id: "v3-winners",
    edition: "InspiHER{Tech} V3.0",
    shortEdition: "V3.0",
    year: "2025",
    imageSrc: "/images/past-events/v3-winners.webp",
    alt: "InspiHER{Tech} V3.0 champions and runners-up on stage",
    objectPosition: "50% 18%",
  },
  {
    id: "v3-community",
    edition: "InspiHER{Tech} V3.0",
    shortEdition: "V3.0",
    year: "2025",
    imageSrc: "/images/past-events/v3-community.webp",
    alt: "InspiHER{Tech} V3.0 delegates, guests, and organising committee",
    objectPosition: "50% 45%",
  },
  {
    id: "v3-awards",
    edition: "InspiHER{Tech} V3.0",
    shortEdition: "V3.0",
    year: "2025",
    imageSrc: "/images/past-events/v3-awards.webp",
    alt: "InspiHER{Tech} V3.0 certificate presentation on stage",
    objectPosition: "50% 24%",
  },
];
