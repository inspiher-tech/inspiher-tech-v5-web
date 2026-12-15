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
import { RoadmapSection } from "@/components/sections/RoadmapSection";
import { StatementSection } from "@/components/sections/StatementSection";
import { ABOUT_DATA } from "@/data/about";
import { CTA_DATA, MARQUEE_DATA, PARTNER_DATA } from "@/data/community";
import { FAQ_DATA } from "@/data/faq";
import { GUIDELINES_DATA, STATEMENT_DATA } from "@/data/guidelines";
import { HERO_DATA } from "@/data/hero";
import { LEGAL_DATA } from "@/data/legal";
import { ROADMAP_DATA } from "@/data/roadmap";
import { SITE_CONFIG } from "@/data/site";
import { TEAM_AND_CONTACT_DATA } from "@/data/team";

export default function HomePage() {
  return (
    <SiteExperienceProvider>
      <Preloader logoSrc={SITE_CONFIG.logoSrc} />
      <SkipLink href={SITE_CONFIG.skipHref} label={SITE_CONFIG.skipLabel} />
      <Navbar
        logoSrc={SITE_CONFIG.logoSrc}
        logoAlt={SITE_CONFIG.logoAlt}
        links={SITE_CONFIG.navLinks}
        registerCta={SITE_CONFIG.registerCta}
      />
      <PortraitActor assets={HERO_DATA.portrait} />

      <MainShell>
        <HeroSection data={HERO_DATA} />
        <AboutSection data={ABOUT_DATA} bustSrc={HERO_DATA.portrait.bustSrc} />
        <RoadmapSection
          data={ROADMAP_DATA}
          bustSrc={HERO_DATA.portrait.bustSrc}
        />
        <StatementSection data={STATEMENT_DATA} />
        <GuidelinesSection data={GUIDELINES_DATA} />
        <MarqueeSection data={MARQUEE_DATA} />
        <PartnerSection data={PARTNER_DATA} />
        <CtaSection data={CTA_DATA} />
        <FaqSection data={FAQ_DATA} />
        <ContactSection data={TEAM_AND_CONTACT_DATA} />
      </MainShell>

      <MobileTabBar
        tabs={SITE_CONFIG.mobileTabs}
        registerHref={SITE_CONFIG.registerCta.href}
      />
      <Footer
        logoSrc={SITE_CONFIG.logoSrc}
        logoAlt={SITE_CONFIG.logoAlt}
        description={SITE_CONFIG.footerDescription}
        disclaimer={SITE_CONFIG.footerDisclaimer}
        navLinks={SITE_CONFIG.navLinks}
        addressLines={SITE_CONFIG.footerAddressLines}
        megaWordmark={SITE_CONFIG.megaWordmark}
        copyright={SITE_CONFIG.copyright}
        legalLinks={SITE_CONFIG.legalLinks}
        motto={SITE_CONFIG.motto}
      />
      <LegalOverlay data={LEGAL_DATA} />
      <RegistrationModal />
      <WelcomeCaption />
    </SiteExperienceProvider>
  );
}
