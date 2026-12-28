"use client";

import type { NavLinkItem } from "@/types/site";
import { ArrowUpRightIcon } from "./Icons";
import { useSiteExperience } from "./SiteExperienceProvider";
import styles from "./Footer.module.css";

interface FooterProps {
  logoSrc: string;
  logoAlt: string;
  description: string;
  disclaimer: string;
  addressLines: readonly string[];
  email: string;
  megaWordmark: string;
  copyright: string;
  legalLinks: readonly NavLinkItem[];
  motto: string;
}

const DEVELOPER_CREDIT_LABEL = "dev @m3thum.09";
const DEVELOPER_CREDIT_URL = "https://www.linkedin.com/in/methummandinu";

export function Footer({
  logoSrc,
  logoAlt,
  description,
  disclaimer,
  addressLines,
  email,
  megaWordmark,
  copyright,
  legalLinks,
  motto,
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

        <div className={styles.megaWrap} aria-hidden="true">
          <div className={styles.mega} data-footer-mega>
            {megaWordmark}
          </div>
        </div>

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
              href={DEVELOPER_CREDIT_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.devCredit}
            >
              {DEVELOPER_CREDIT_LABEL}
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
