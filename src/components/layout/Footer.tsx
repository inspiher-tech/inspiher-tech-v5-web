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
  navLinks: readonly NavLinkItem[];
  addressLines: readonly string[];
  megaWordmark: string;
  copyright: string;
  legalLinks: readonly NavLinkItem[];
  motto: string;
}

export function Footer({
  logoSrc,
  logoAlt,
  description,
  disclaimer,
  navLinks,
  addressLines,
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
          <div>
            <img
              className={styles.logo}
              src={logoSrc}
              alt={logoAlt}
              loading="lazy"
              decoding="async"
            />
            <p>{description}</p>
            <p className="fine">{disclaimer}</p>
          </div>
          <nav aria-label="Footer">
            {navLinks.map((item) => (
              <a key={item.href} href={item.href}>
                {item.label}
              </a>
            ))}
          </nav>
          <div>
            <p>
              {addressLines.map((line, index) => (
                <span key={line}>
                  {line}
                  {index < addressLines.length - 1 ? <br /> : null}
                </span>
              ))}
            </p>
            <a className="link" href="#home" style={{ marginTop: 14 }}>
              Back to top <ArrowUpRightIcon />
            </a>
          </div>
        </div>
        <div className={styles.mega} aria-hidden="true" data-footer-mega>
          {megaWordmark}
        </div>
        <div className={styles.legal} data-footer-legal>
          <span>{copyright}</span>
          <nav className={styles.lnks} aria-label="Legal">
            {legalLinks.map((item) => (
              <a key={item.href} href={item.href}>
                {item.label}
              </a>
            ))}
          </nav>
          <b>{motto}</b>
        </div>
      </div>
    </footer>
  );
}

