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

const MARQUEE_REPEATS = [0, 1, 2, 3] as const;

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
            <ul className={styles.socialRow} aria-label="Social links">
              {socials.map((item) => (
                <li key={item.platform}>
                  <a
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.socialBtn}
                    aria-label={item.label}
                    title={item.label}
                  >
                    <SocialGlyph platform={item.platform} />
                    <span className={styles.srOnly}>{item.label}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div className={styles.venueZone}>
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
      </div>

      {/* Continuous GPU-only horizontal stencil marquee */}
      <div className={styles.megaWrap} aria-hidden="true" data-footer-mega>
        <div className={styles.megaTrack} data-footer-marquee-track>
          <div className={styles.megaGroup}>
            {MARQUEE_REPEATS.map((idx) => (
              <span key={`a-${idx}`} className={styles.megaItem}>
                <span className={styles.megaLead}>{megaWordmark}</span>
                <span className={styles.megaAccent}>&#123;Tech&#125;</span>
                <span className={styles.megaDot}>·</span>
              </span>
            ))}
          </div>
          <div className={`${styles.megaGroup} ${styles.megaGroupDuplicate}`}>
            {MARQUEE_REPEATS.map((idx) => (
              <span key={`b-${idx}`} className={styles.megaItem}>
                <span className={styles.megaLead}>{megaWordmark}</span>
                <span className={styles.megaAccent}>&#123;Tech&#125;</span>
                <span className={styles.megaDot}>·</span>
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Balanced 3-zone bottom bar */}
      <div className="wrap">
        <div className={styles.legal} data-footer-legal>
          <span className={styles.copy}>{copyright}</span>
          <b className={styles.motto}>{motto}</b>
          <div className={styles.legalRight}>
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
