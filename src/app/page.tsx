import { HeroSection } from "@/components/hero/HeroSection";
import { PortraitActor } from "@/components/hero/PortraitActor";
import { WelcomeCaption } from "@/components/hero/WelcomeCaption";
import { Footer } from "@/components/layout/Footer";
import { MainShell } from "@/components/layout/MainShell";
import { MobileTabBar } from "@/components/layout/MobileTabBar";
import { Navbar } from "@/components/layout/Navbar";
import { SiteExperienceProvider } from "@/components/layout/SiteExperienceProvider";
import { SkipLink } from "@/components/layout/SkipLink";
import { LegalOverlay } from "@/components/overlays/LegalOverlay";
import { Preloader } from "@/components/overlays/Preloader";
import { RegistrationModal } from "@/components/overlays/RegistrationModal";
import { AboutSection } from "@/components/sections/AboutSection";
import { ContactSection } from "@/components/sections/ContactSection";
import { CtaSection } from "@/components/sections/CtaSection";
import { FaqSection } from "@/components/sections/FaqSection";
import { GuidelinesSection } from "@/components/sections/GuidelinesSection";
import { MarqueeSection } from "@/components/sections/MarqueeSection";
import { PartnerSection } from "@/components/sections/PartnerSection";
import { PastEventsSection } from "@/components/sections/PastEventsSection";
import { RoadmapSection } from "@/components/sections/RoadmapSection";
import { StatementSection } from "@/components/sections/StatementSection";
import { DEVELOPER_CREDIT, SOCIAL_LINKS } from "@/config/socials";
import { ABOUT_DATA } from "@/data/about";
import { CTA_DATA, MARQUEE_DATA, PARTNER_DATA } from "@/data/community";
import {
  EVENT_END_ISO,
  EVENT_FINAL_VENUE,
  EVENT_MILESTONES,
  EVENT_START_ISO,
} from "@/data/eventConfig";
import { FAQ_DATA } from "@/data/faq";
import { GUIDELINES_DATA, STATEMENT_DATA } from "@/data/guidelines";
import { HERO_DATA } from "@/data/hero";
import { LEGAL_DATA } from "@/data/legal";
import { PAST_EVENTS_ITEMS, PAST_EVENTS_META } from "@/data/pastEvents";
import { ROADMAP_DATA } from "@/data/roadmap";
import { SITE_CONFIG } from "@/data/site";
import { TEAM_AND_CONTACT_DATA } from "@/data/team";
import { resolvePastEvents } from "@/lib/resolvePastEvents";

const ORGANIZATION_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "IEEE Women in Engineering Student Branch Affinity Group of SLTC",
  url: "https://www.inspiher.tech",
  logo: "https://www.inspiher.tech/images/inspiher-logo.png",
  email: "wie@sltc.edu.lk",
};

const EVENT_ORGANIZER = {
  "@type": "Organization",
  name: "IEEE Women in Engineering Student Branch Affinity Group of SLTC",
  url: "https://www.inspiher.tech/",
};

const EVENT_PERFORMER = {
  "@type": "PerformingGroup",
  name: "IEEE Women in Engineering Student Branch Affinity Group of SLTC",
};

const EVENT_OFFERS = {
  "@type": "Offer",
  url: "https://www.inspiher.tech/",
  price: "0",
  priceCurrency: "LKR",
  availability: "https://schema.org/InStock",
  validFrom: "2026-12-30T00:00:00+05:30",
};

const EVENT_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "Event",
  name: "InspiHer{Tech} v5.0 | Agentic AI for Sustainability",
  url: "https://www.inspiher.tech",
  description: `Agentic AI for Sustainability competition and workshop series organised by the IEEE WIE Student Branch Affinity Group of SLTC, ending with the hackathon at ${EVENT_FINAL_VENUE}.`,
  startDate: EVENT_START_ISO,
  endDate: EVENT_END_ISO,
  eventAttendanceMode: "https://schema.org/MixedEventAttendanceMode",
  eventStatus: "https://schema.org/EventScheduled",
  image: ["https://www.inspiher.tech/images/inspiher-logo.png"],
  location: [
    {
      "@type": "VirtualLocation",
      url: "https://www.inspiher.tech",
    },
    {
      "@type": "Place",
      name: `${EVENT_FINAL_VENUE}, Sri Lanka`,
      address: {
        "@type": "PostalAddress",
        streetAddress: "FF8 Hall, SLTC Premises",
        addressLocality: "Padukka",
        addressCountry: "LK",
      },
    },
  ],
  organizer: {
    "@type": "Organization",
    name: "IEEE Women in Engineering Student Branch Affinity Group of SLTC",
    url: "https://www.inspiher.tech",
  },
  performer: EVENT_PERFORMER,
  offers: EVENT_OFFERS,
  subEvent: EVENT_MILESTONES.map((m) => ({
    "@type": "Event",
    name: m.title,
    startDate: m.startAt,
    endDate: m.endAt,
    eventAttendanceMode:
      m.mode === "Physical"
        ? "https://schema.org/OfflineEventAttendanceMode"
        : "https://schema.org/OnlineEventAttendanceMode",
    ...(m.id === "phase-3-agentrix"
      ? {
          description:
            "In-person final hackathon of InspiHer{Tech} v5.0 at FF8 Hall, SLTC Premises, Padukka, Sri Lanka.",
          image: "https://www.inspiher.tech/images/inspiher-logo.png",
          eventStatus: "https://schema.org/EventScheduled",
          organizer: EVENT_ORGANIZER,
          performer: EVENT_PERFORMER,
          offers: EVENT_OFFERS,
        }
      : {}),
    ...(m.mode === "Physical"
      ? {
          location: {
            "@type": "Place",
            name: `${m.venue}, Sri Lanka`,
            address: {
              "@type": "PostalAddress",
              streetAddress: "FF8 Hall, SLTC Premises",
              addressLocality: "Padukka",
              addressCountry: "LK",
            },
          },
        }
      : {}),
  })),
};

function serializeJsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export default function HomePage() {
  const pastEvents = resolvePastEvents(PAST_EVENTS_ITEMS);
  const preloadAssets = [
    SITE_CONFIG.logoSrc,
    HERO_DATA.organizerLogoSrc,
    HERO_DATA.portrait.bustSrc,
    HERO_DATA.portrait.mobileChestSrc,
    HERO_DATA.portrait.depthSrc,
    HERO_DATA.portrait.lidsSrc,
    HERO_DATA.portrait.lashSrc,
    GUIDELINES_DATA.imageSrc,
    ...pastEvents
      .filter((item) => item.hasImage && item.resolvedSrc)
      .map((item) => item.resolvedSrc as string),
  ];

  return (
    <SiteExperienceProvider>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: serializeJsonLd(ORGANIZATION_JSON_LD),
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(EVENT_JSON_LD) }}
      />
      <Preloader
        logoSrc={SITE_CONFIG.logoSrc}
        preloadAssets={preloadAssets}
      />
      <SkipLink href={SITE_CONFIG.skipHref} label={SITE_CONFIG.skipLabel} />
      <Navbar
        logoSrc={SITE_CONFIG.logoSrc}
        logoAlt={SITE_CONFIG.logoAlt}
        links={SITE_CONFIG.navLinks}
        registerCta={SITE_CONFIG.registerCta}
      />
      <div className="page-layer">
        <PortraitActor assets={HERO_DATA.portrait} />

        <MainShell>
          <HeroSection data={HERO_DATA} />
          <AboutSection data={ABOUT_DATA} bustSrc={HERO_DATA.portrait.bustSrc} />
          <RoadmapSection
            data={ROADMAP_DATA}
            bustSrc={HERO_DATA.portrait.bustSrc}
          />
          <div className="page-curtain" data-page-curtain>
            <PastEventsSection meta={PAST_EVENTS_META} items={pastEvents} />
            <StatementSection data={STATEMENT_DATA} />
            <GuidelinesSection data={GUIDELINES_DATA} />
            <MarqueeSection data={MARQUEE_DATA} />
            <PartnerSection data={PARTNER_DATA} />
            <div className="cta-faq-stage" data-cta-stage>
              <CtaSection data={CTA_DATA} />
              <FaqSection data={FAQ_DATA} />
            </div>
            <ContactSection data={TEAM_AND_CONTACT_DATA} />
          </div>
        </MainShell>
      </div>

      <MobileTabBar
        tabs={SITE_CONFIG.mobileTabs}
        registerHref={SITE_CONFIG.registerCta.href}
      />
      <Footer
        logoSrc={SITE_CONFIG.logoSrc}
        logoAlt={SITE_CONFIG.logoAlt}
        description={SITE_CONFIG.footerDescription}
        disclaimer={SITE_CONFIG.footerDisclaimer}
        socials={SOCIAL_LINKS}
        addressLines={SITE_CONFIG.footerAddressLines}
        email={SITE_CONFIG.footerEmail}
        megaWordmark={SITE_CONFIG.megaWordmark}
        copyright={SITE_CONFIG.copyright}
        legalLinks={SITE_CONFIG.legalLinks}
        motto={SITE_CONFIG.motto}
        developerCredit={DEVELOPER_CREDIT}
        organizerLogoSrc={HERO_DATA.organizerLogoSrc}
        organizerLogoAlt={HERO_DATA.organizerLogoAlt}
      />
      <LegalOverlay data={LEGAL_DATA} />
      <RegistrationModal />
      <WelcomeCaption />
    </SiteExperienceProvider>
  );
}
