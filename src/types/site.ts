export interface NavLinkItem {
  readonly label: string;
  readonly href: string;
}

export interface MobileTabItem {
  readonly label: string;
  readonly href: string;
  readonly icon: "home" | "about" | "roadmap" | "faq";
}

export interface SiteConfig {
  readonly title: string;
  readonly tagline: string;
  readonly motto: string;
  readonly logoSrc: string;
  readonly logoAlt: string;
  readonly skipLabel: string;
  readonly skipHref: string;
  readonly registerCta: NavLinkItem;
  readonly navLinks: readonly NavLinkItem[];
  readonly mobileTabs: readonly MobileTabItem[];
  readonly footerDescription: string;
  readonly footerDisclaimer: string;
  readonly footerAddressLines: readonly string[];
  readonly footerEmail: string;
  readonly megaWordmark: string;
  readonly copyright: string;
  readonly legalLinks: readonly NavLinkItem[];
}

export type SpeechCaptionTuple = readonly [startSec: number, endSec: number, text: string];

export type MilestoneStatus = "upcoming" | "active" | "closing" | "completed";

export type VoiceCueEmphasis =
  | "welcome"
  | "warm"
  | "mission"
  | "host"
  | "workshops"
  | "finals"
  | "inspire"
  | "cta";

export interface SpeechData {
  readonly fps: number;
  readonly o: readonly number[];
  readonly w: readonly number[];
  readonly caps: readonly SpeechCaptionTuple[];
  readonly emphases?: readonly VoiceCueEmphasis[];
}

export interface PortraitAssets {
  readonly bustSrc: string;
  readonly mobileChestSrc: string;
  readonly bustAlt: string;
  readonly depthSrc: string;
  readonly lidsSrc: string;
  readonly lashSrc: string;
  readonly vertexShader: string;
  readonly fragmentShader: string;
}

export interface HeroData {
  readonly ariaLabel: string;
  readonly kickerLead: string;
  readonly kickerMotto: string;
  readonly headline: string;
  readonly pillVersion: string;
  readonly pillLabel: string;
  readonly introCopy: string;
  readonly playLabel: string;
  readonly stopLabel: string;
  readonly roadmapCta: NavLinkItem;
  readonly organizedByLabel: string;
  readonly organizerLogoSrc: string;
  readonly organizerLogoAlt: string;
  readonly countdownTitle: string;
  readonly countdownTargetIso: string;
  readonly countdownDateLabel: string;
  readonly countdownPhaseLabel: string;
  readonly welcomeAudioSrc: string;
  readonly speech: SpeechData;
  readonly portrait: PortraitAssets;
}

export interface StatItem {
  readonly count: number;
  readonly formatted: string;
  readonly label: string;
}

export interface FocusCardItem {
  readonly index: number;
  readonly icon: "learning" | "code";
  readonly label: string;
  readonly description: string;
}

export interface AboutData {
  readonly id: string;
  readonly badge: string;
  readonly eyebrowMeta: string;
  readonly titleLead: string;
  readonly titleEm: string;
  readonly lead: string;
  readonly roadmapLink: NavLinkItem;
  readonly stats: readonly StatItem[];
  readonly focusCards: readonly FocusCardItem[];
  readonly objectivesLabel: string;
  readonly objectivesHeading: string;
  readonly objectives: readonly string[];
  readonly audienceLabel: string;
  readonly audienceHeading: string;
  readonly audienceChips: readonly string[];
  readonly dockBgWord: string;
}

export interface RoadmapFact {
  readonly label: string;
  readonly value: string;
  readonly dateTime?: string;
}

export type ActiveCountdownLabel = "ENDS IN";

export interface RoadmapStep {
  readonly id: string;
  readonly index: number;
  readonly numberLabel: string;
  readonly startAt: string;
  readonly endAt: string;
  readonly dateRangeLabel: string;
  readonly activeCountdownLabel: ActiveCountdownLabel;
  readonly mode: "Online" | "Physical";
  readonly venue: string;
  readonly venuePill: string;
  readonly isFinal?: boolean;
  readonly title: string;
  readonly stageLabel: string;
  readonly outcomeTitle: string;
  readonly description: string;
}

export interface RoadmapData {
  readonly id: string;
  readonly badge: string;
  readonly eyebrowMeta: string;
  readonly dockBgWord: string;
  readonly titleLead: string;
  readonly titleEm: string;
  readonly lead: string;
  readonly steps: readonly RoadmapStep[];
}

export interface StatementData {
  readonly ariaLabel: string;
  readonly leadText: string;
  readonly highlightText: string;
}

export interface GuidelinesData {
  readonly id: string;
  readonly badge: string;
  readonly eyebrowMeta: string;
  readonly imageSrc: string;
  readonly imageAlt: string;
  readonly imageWidth: number;
  readonly imageHeight: number;
  readonly titleLead: string;
  readonly titleEm: string;
  readonly rules: readonly string[];
  readonly disabledCtaLabel: string;
}

export interface MarqueeData {
  readonly items: readonly string[];
  readonly repeatCount: number;
}

export interface PartnerData {
  readonly id: string;
  readonly badge: string;
  readonly eyebrowMeta: string;
  readonly titleLead: string;
  readonly titleEm: string;
  readonly lead: string;
  readonly braceSymbol: string;
  readonly cardLabel: string;
  readonly cardHeading: string;
  readonly cardDescription: string;
  readonly sponsorCtaLabel: string;
  readonly sponsorMailHref: string;
  readonly contactLead: string;
  readonly contactEmail: string;
}

export interface CtaData {
  readonly id: string;
  readonly runningText: string;
  readonly label: string;
  readonly titleLead: string;
  readonly titleEm: string;
  readonly lead: string;
  readonly disabledButtonLabel: string;
}

export interface FaqItem {
  readonly question: string;
  readonly answer?: string;
  readonly answerLines?: readonly string[];
  readonly defaultOpen?: boolean;
}

export interface FaqData {
  readonly id: string;
  readonly badge: string;
  readonly eyebrowMeta: string;
  readonly titleLead: string;
  readonly titleEm: string;
  readonly items: readonly FaqItem[];
}

export interface ContactCard {
  readonly index: number;
  readonly icon: "location" | "mail" | "social";
  readonly label: string;
  readonly lines?: readonly string[];
  readonly emails?: readonly string[];
}

export interface TeamMember {
  readonly role: string;
  readonly organization: string;
  readonly assignee: string;
  readonly phone?: string;
  readonly email?: string;
  readonly avatarSrc?: string;
  readonly avatarAlt?: string;
}

export interface TeamAndContactData {
  readonly id: string;
  readonly badge: string;
  readonly eyebrowMeta: string;
  readonly titleLead: string;
  readonly titleEm: string;
  readonly lead: string;
  readonly orgHeading: string;
  readonly contactCards: readonly ContactCard[];
  readonly teamHeading: string;
  readonly teamAriaLabel: string;
  readonly teamMembers: readonly TeamMember[];
}

export type LegalTabId = "credits" | "privacy";

export interface CreditEntry {
  readonly term: string;
  readonly detail: string;
}

export interface PrivacyGlanceItem {
  readonly label: string;
  readonly text: string;
}

export interface PrivacyRichPart {
  readonly text: string;
  readonly bold?: boolean;
  readonly href?: string;
}

export interface PrivacyParagraph {
  readonly parts: readonly PrivacyRichPart[];
}

export interface PrivacyBullet {
  readonly leadBold?: string;
  readonly parts: readonly PrivacyRichPart[];
}

export interface PrivacySection {
  readonly id: string;
  readonly number: string;
  readonly title: string;
  readonly blocks: readonly (
    | { readonly kind: "p"; readonly paragraph: PrivacyParagraph }
    | { readonly kind: "ul"; readonly items: readonly PrivacyBullet[] }
  )[];
}

export interface LegalData {
  readonly creditsTitleLead: string;
  readonly creditsTitleEm: string;
  readonly creditsSectionLabel: string;
  readonly creditsEntries: readonly CreditEntry[];
  readonly creditsFooterPrefix: string;
  readonly creditsFooterLinkLabel: string;
  readonly creditsFooterSuffix: string;
  readonly privacyTitleLead: string;
  readonly privacyTitleEm: string;
  readonly privacyMeta: string;
  readonly privacyGlance: readonly PrivacyGlanceItem[];
  readonly privacySections: readonly PrivacySection[];
}

