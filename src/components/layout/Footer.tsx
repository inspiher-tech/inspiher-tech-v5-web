"use client";

import { useEffect, useRef } from "react";
import type { DeveloperCredit, SocialLink, SocialPlatform } from "@/config/socials";
import { EVENT_FINAL_DATE_LABEL } from "@/data/eventConfig";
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
  organizerLogoSrc?: string;
  organizerLogoAlt?: string;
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

function splitCopyright(text: string): { main: string; org: string | null } {
  const sepIndex = text.indexOf(" · ");
  if (sepIndex === -1) return { main: text, org: null };
  return {
    main: text.slice(0, sepIndex),
    org: text.slice(sepIndex + 3),
  };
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
  organizerLogoSrc,
  organizerLogoAlt,
}: FooterProps) {
  void logoSrc;
  void logoAlt;
  void disclaimer;
  void motto;

  const { isOverlayBlockingContent } = useSiteExperience();
  const footerRef = useRef<HTMLElement | null>(null);
  const { main: copyMain, org: copyOrg } = splitCopyright(copyright);

  useEffect(() => {
    const footerEl = footerRef.current;
    if (!footerEl) return;

    const setStaticInteractive = () => {
      footerEl.dataset.curtainMode = "static";
      footerEl.dataset.curtainState = "interactive";
      footerEl.style.setProperty("--reveal", "1");
    };

    const reducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reducedQuery.matches) {
      setStaticInteractive();
      return;
    }

    const curtainEl = document.querySelector<HTMLElement>("[data-page-curtain]");
    if (!curtainEl) {
      setStaticInteractive();
      return;
    }

    let rafId = 0;
    let lastWinWidth = window.innerWidth;
    let lastWinHeight = window.innerHeight;
    let lastFooterHeight = footerEl.offsetHeight;
    let isStickyMode = true;

    const evaluateMode = () => {
      if (reducedQuery.matches) {
        isStickyMode = false;
        setStaticInteractive();
        return;
      }
      const fitsViewport = footerEl.offsetHeight <= window.innerHeight + 4;
      isStickyMode = fitsViewport;
      if (!fitsViewport) {
        setStaticInteractive();
      } else {
        footerEl.dataset.curtainMode = "sticky";
      }
    };

    const syncReveal = () => {
      rafId = 0;
      if (!isStickyMode) return;

      const curtainRect = curtainEl.getBoundingClientRect();
      const vh = window.innerHeight;
      const fh = Math.max(footerEl.offsetHeight, 1);

      if (curtainRect.top > 0) {
        if (footerEl.dataset.curtainState !== "dormant") {
          footerEl.dataset.curtainState = "dormant";
        }
        footerEl.style.setProperty("--reveal", "0");
        return;
      }

      const exposed = vh - curtainRect.bottom;
      const progress = Math.max(0, Math.min(1, exposed / fh));
      footerEl.style.setProperty("--reveal", progress.toFixed(4));

      const nextState =
        progress >= 0.08 ? "interactive" : exposed > -80 ? "revealing" : "armed";
      if (footerEl.dataset.curtainState !== nextState) {
        footerEl.dataset.curtainState = nextState;
      }
    };

    const scheduleSync = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(syncReveal);
    };

    const onScroll = () => {
      scheduleSync();
    };

    const onResize = () => {
      const nextWidth = window.innerWidth;
      const nextHeight = window.innerHeight;
      const widthChanged = Math.abs(nextWidth - lastWinWidth) >= 2;
      const heightChangedBig = Math.abs(nextHeight - lastWinHeight) >= 120;
      if (!widthChanged && !heightChangedBig) {
        scheduleSync();
        return;
      }
      lastWinWidth = nextWidth;
      lastWinHeight = nextHeight;
      evaluateMode();
      syncReveal();
    };

    const onReducedChange = () => {
      evaluateMode();
      syncReveal();
    };

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(() => {
        const nextWidth = window.innerWidth;
        const nextFooterHeight = footerEl.offsetHeight;
        if (
          Math.abs(nextWidth - lastWinWidth) >= 2 ||
          Math.abs(nextFooterHeight - lastFooterHeight) >= 12
        ) {
          lastWinWidth = nextWidth;
          lastFooterHeight = nextFooterHeight;
          evaluateMode();
          syncReveal();
        }
      });
      resizeObserver.observe(footerEl);
    }

    evaluateMode();
    syncReveal();

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    reducedQuery.addEventListener("change", onReducedChange);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      reducedQuery.removeEventListener("change", onReducedChange);
      resizeObserver?.disconnect();
    };
  }, []);

  return (
    <footer
      ref={footerRef}
      className={styles.footer}
      inert={isOverlayBlockingContent}
      data-curtain-footer
      data-curtain-mode="sticky"
      data-curtain-state="dormant"
    >
      <i className={styles.fline} aria-hidden="true" />
      <div className={styles.ambientDome} aria-hidden="true" />
      <div className={styles.subtleGrid} aria-hidden="true" />

      <div className={styles.footerInner}>
        {/* Calm Swiss-editorial grid centered above the wordmark */}
        <div className={styles.editorialStage}>
          <div className="wrap">
            <div className={styles.editorialGrid} data-footer-editorial>
              <div className={styles.statementCol}>
                <div className={styles.eyebrowRow}>
                  <span className={styles.eyebrowBrand}>
                    {megaWordmark}&#123;Tech&#125;
                  </span>
                  <span className={styles.versionPill}>V5.0</span>
                </div>
                <p className={styles.statement}>{description}</p>
                <div className={styles.metaChip}>
                  <i className={styles.metaDot} aria-hidden="true" />
                  <span>FINALS · {EVENT_FINAL_DATE_LABEL.toUpperCase()} · SLTC PADUKKA</span>
                </div>
                {organizerLogoSrc ? (
                  <div className={`${styles.organizerWrap} ${styles.desktopOnly}`}>
                    <img
                      src={organizerLogoSrc}
                      alt={organizerLogoAlt ?? "Organizers"}
                      className={styles.organizerLogo}
                      loading="lazy"
                      decoding="async"
                    />
                  </div>
                ) : null}
              </div>

              {/* Mobile-only bespoke architectural glass Bento closing card */}
              <div className={styles.mobileBento}>
                {organizerLogoSrc ? (
                  <div className={styles.bentoOrgRow}>
                    <img
                      src={organizerLogoSrc}
                      alt={organizerLogoAlt ?? "Organizers"}
                      className={styles.bentoOrgLogo}
                      loading="lazy"
                      decoding="async"
                    />
                  </div>
                ) : null}

                <div className={styles.bentoLocationRow}>
                  <div className={styles.bentoLocationText}>
                    <span className={styles.bentoLabel}>Location</span>
                    <p className={styles.bentoAddress}>
                      {addressLines.map((line, index) => (
                        <span key={line}>
                          {line}
                          {index < addressLines.length - 1 ? <br /> : null}
                        </span>
                      ))}
                    </p>
                  </div>
                  <a
                    className={styles.bentoTopBtn}
                    href="#home"
                    aria-label="Back to top"
                    title="Back to top"
                  >
                    <ArrowUpRightIcon className={styles.bentoTopIcon} />
                    <span className={styles.bentoTopText}>Top</span>
                  </a>
                </div>

                <a className={styles.bentoEmailRow} href={`mailto:${email}`}>
                  <div className={styles.bentoEmailMeta}>
                    <span className={styles.bentoLabel}>Direct Mail</span>
                    <span className={styles.bentoEmailValue}>{email}</span>
                  </div>
                  <span className={styles.bentoEmailArrow} aria-hidden="true">
                    <ArrowUpRightIcon className={styles.bentoArrowSvg} />
                  </span>
                </a>

                <ul className={styles.bentoSocialDock} aria-label="Social links">
                  {socials.map((item) => (
                    <li key={item.platform} className={styles.bentoSocialCell}>
                      <a
                        href={item.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={styles.bentoSocialLink}
                        aria-label={item.label}
                        title={item.label}
                      >
                        <SocialGlyph platform={item.platform} />
                      </a>
                    </li>
                  ))}
                </ul>
              </div>

              <div className={`${styles.connectCol} ${styles.desktopOnly}`}>
                <span className={styles.colLabel}>Connect</span>
                <ul className={styles.socialList} aria-label="Social links">
                  {socials.map((item) => (
                    <li key={item.platform}>
                      <a
                        href={item.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={styles.socialLink}
                        aria-label={item.label}
                        title={item.label}
                      >
                        <SocialGlyph platform={item.platform} />
                        <span className={styles.socialLabel}>{item.label}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </div>

              <div className={`${styles.locationCol} ${styles.desktopOnly}`}>
                <span className={styles.colLabel}>Location</span>
                <p className={styles.address}>
                  {addressLines.map((line, index) => (
                    <span key={line}>
                      {line}
                      {index < addressLines.length - 1 ? <br /> : null}
                    </span>
                  ))}
                </p>
                <div className={styles.locActions}>
                  <a className={styles.emailLink} href={`mailto:${email}`}>
                    {email}
                  </a>
                  <a
                    className={styles.backTopPill}
                    href="#home"
                    aria-label="Back to top"
                  >
                    <span className={styles.backTopFull}>Back to top</span>
                    <span className={styles.backTopShort} aria-hidden="true">
                      Top
                    </span>
                    <ArrowUpRightIcon className={styles.backTopIcon} />
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Lower enlarged wordmark marquee & crisp bottom bar */}
        <div className={styles.bottomStage}>
          <div className={styles.megaViewport} aria-hidden="true" data-footer-mega>
            <div className={styles.megaTrack}>
              <div className={styles.megaGroup}>
                <span className={styles.megaWordmark}>
                  {megaWordmark}&#123;Tech&#125;
                </span>
                <span className={styles.megaDot}>·</span>
                <span className={styles.megaWordmark}>
                  {megaWordmark}&#123;Tech&#125;
                </span>
                <span className={styles.megaDot}>·</span>
              </div>
              <div className={styles.megaGroup} data-mega-clone>
                <span className={styles.megaWordmark}>
                  {megaWordmark}&#123;Tech&#125;
                </span>
                <span className={styles.megaDot}>·</span>
                <span className={styles.megaWordmark}>
                  {megaWordmark}&#123;Tech&#125;
                </span>
                <span className={styles.megaDot}>·</span>
              </div>
            </div>
          </div>

          <div className="wrap">
            <div className={styles.legal} data-footer-legal>
              <span className={styles.copy}>
                <span className={styles.copyMain}>{copyMain}</span>
                {copyOrg ? (
                  <>
                    <span className={styles.copySep} aria-hidden="true">
                      {" · "}
                    </span>
                    <span className={styles.copyOrg}>{copyOrg}</span>
                  </>
                ) : null}
              </span>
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
        </div>
      </div>
    </footer>
  );
}
