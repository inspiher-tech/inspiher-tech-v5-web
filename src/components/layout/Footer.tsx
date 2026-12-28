"use client";

import type { DeveloperCredit, SocialLink, SocialPlatform } from "@/config/socials";
import type { NavLinkItem } from "@/types/site";
import {
  ArrowUpRightIcon,
  FacebookIcon,
  InstagramIcon,
  LinkedInIcon,
  WhatsAppIcon,
} from "./Icons";
import { useSiteExperience } from "./SiteExperienceProvider";
import styles from "./Footer.module.css";

interface FooterProps {
  logoSrc: string;
  logoAlt: string;
  description: string;
  disclaimer: string;
  socials: readonly SocialLink[];
  addressLines: readonly string[];
  email: string;
  megaWordmark: string;
  copyright: string;
  legalLinks: readonly NavLinkItem[];
  motto: string;
  developerCredit: DeveloperCredit;
}

function SocialGlyph({ platform }: { platform: SocialPlatform }) {
  switch (platform) {
    case "facebook":
      return <FacebookIcon />;
    case "instagram":
      return <InstagramIcon />;
    case "linkedin":
      return <LinkedInIcon />;
    case "whatsapp":
      return <WhatsAppIcon />;
  }
}

export function Footer({
  logoSrc,
  logoAlt,
  description,
  disclaimer,
  socials,
  addressLines,
  email,
  megaWordmark,
  copyright,
  legalLinks,
  motto,
  developerCredit,
}: FooterProps) {
  const { isOverlayBlockingContent } = useSiteExperience();

  return (
    <footer className={styles.footer} inert={isOverlayBlockingContent}>
      <i className={styles.fline} aria-hidden="true" data-footer-line />
      <div className="wrap">
        <div className={styles.fgrid} data-footer-grid>
          {/* Zone 1: Brand */}
          <div className={styles.brandZone}>
            <img
              className={styles.logo}
              src={logoSrc}
              alt={logoAlt}
              loading="lazy"
              decoding="async"
            />
            <p className={styles.desc}>{description}</p>
            <p className={styles.disclaimer}>{disclaimer}</p>
          </div>

          {/* Zone 2: Socials (2x2 grid) */}
          <div className={styles.socialZone}>
            <p className={styles.zoneHeading}>We&apos;re social</p>
            <ul className={styles.socialGrid}>
              {socials.map((item) => (
                <li key={item.platform}>
                  <a
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.socialLink}
                  >
                    <span className={styles.socialIcon} aria-hidden="true">
                      <SocialGlyph platform={item.platform} />
                    </span>
                    <span>{item.label}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Zone 3: Venue & Contact */}
          <div className={styles.venueZone}>
            <p className={styles.zoneHeading}>Venue &amp; contact</p>
            <p className={styles.address}>
              {addressLines.map((line, index) => (
                <span key={line}>
                  {line}
                  {index < addressLines.length - 1 ? <br /> : null}
                </span>
              ))}
            </p>
            <a className={styles.emailLink} href={`mailto:${email}`}>
              {email}
            </a>
            <a className={styles.backTop} href="#home">
              <span>Back to top</span>
              <ArrowUpRightIcon className={styles.backTopIcon} />
            </a>
          </div>
        </div>

        {/* Full-width fluid stencil wordmark */}
        <div className={styles.megaWrap} aria-hidden="true">
          <div className={styles.mega} data-footer-mega>
            {megaWordmark}
          </div>
        </div>

        {/* Bottom bar */}
        <div className={styles.legal} data-footer-legal>
          <span className={styles.copy}>{copyright}</span>
          <div className={styles.legalMeta}>
            <nav className={styles.lnks} aria-label="Legal">
              {legalLinks.map((item) => (
                <a key={item.href} href={item.href}>
                  {item.label}
                </a>
              ))}
            </nav>
            <span className={styles.sep} aria-hidden="true">
              ·
            </span>
            <b className={styles.motto}>{motto}</b>
            <span className={styles.sep} aria-hidden="true">
              ·
            </span>
            <a
              href={developerCredit.href}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.devCredit}
            >
              {developerCredit.label}
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
