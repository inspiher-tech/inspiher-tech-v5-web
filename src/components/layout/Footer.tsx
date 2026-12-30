"use client";

import { useEffect, useRef } from "react";
import type { DeveloperCredit, SocialLink } from "@/config/socials";
import { EVENT_FINAL_DATE_LABEL } from "@/data/eventConfig";
import {
  cycleGraphicsPreference,
  getGraphicsPreferenceLabel,
} from "@/lib/graphicsCapability";
import type { NavLinkItem } from "@/types/site";
import { ArrowUpRightIcon } from "./Icons";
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

  const {
    isOverlayBlockingContent,
    graphicsPreference,
    graphicsTier,
    setGraphicsPreference,
  } = useSiteExperience();
  const footerRef = useRef<HTMLElement | null>(null);
  const gfxLabel = getGraphicsPreferenceLabel(graphicsPreference);
  const handleCycleGraphics = () => {
    setGraphicsPreference(cycleGraphicsPreference(graphicsPreference));
  };
  const { main: copyMain, org: copyOrg } = splitCopyright(copyright);
  const formattedDescription = description
    .replace(/\bIEEE WIE\b/g, "IEEE\u00a0WIE")
    .replace(/\bStudent Branch\b/g, "Student\u00a0Branch")
    .replace(/\bof SLTC\./g, "of\u00a0SLTC.");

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
    let curtainBottomDoc = curtainEl.offsetTop + curtainEl.offsetHeight;
    let cachedVh = window.innerHeight;
    let lastRevealStr = "";
    let isStickyMode = true;

    const measureLayout = () => {
      curtainBottomDoc = Math.round(curtainEl.getBoundingClientRect().bottom + window.scrollY);
      lastFooterHeight = Math.max(footerEl.offsetHeight, 1);
      cachedVh = window.innerHeight;
    };

    const evaluateMode = () => {
      if (reducedQuery.matches) {
        isStickyMode = false;
        setStaticInteractive();
        return;
      }
      measureLayout();
      const fitsViewport = footerEl.offsetHeight <= cachedVh + 8;
      isStickyMode = fitsViewport;
      if (!fitsViewport) {
        setStaticInteractive();
      } else {
        footerEl.dataset.curtainMode = "sticky";
      }
    };

    const WARMUP_MARGIN = 450;
    let footerNearViewport = false;

    const syncReveal = () => {
      rafId = 0;
      if (!isStickyMode) return;

      const sy = window.scrollY;
      const exposed = sy + cachedVh - curtainBottomDoc;
      if (
        !footerNearViewport &&
        curtainBottomDoc > cachedVh + 120 &&
        exposed <= -WARMUP_MARGIN
      ) {
        if (footerEl.dataset.curtainState !== "dormant") {
          footerEl.dataset.curtainState = "dormant";
        }
        if (lastRevealStr !== "0") {
          lastRevealStr = "0";
          footerEl.style.setProperty("--reveal", "0");
        }
        return;
      }

      const effectiveExposed = footerNearViewport
        ? Math.max(0, exposed)
        : exposed;
      const progress = Math.max(
        0,
        Math.min(1, effectiveExposed / lastFooterHeight)
      );
      const revealStr = progress.toFixed(4);
      if (revealStr !== lastRevealStr) {
        lastRevealStr = revealStr;
        footerEl.style.setProperty("--reveal", revealStr);
      }

      const nextState =
        progress >= 0.08
          ? "interactive"
          : exposed > -80
            ? "revealing"
            : "armed";
      if (footerEl.dataset.curtainState !== nextState) {
        footerEl.dataset.curtainState = nextState;
      }
    };

    const scheduleSync = () => {
      if (rafId || document.hidden) return;
      rafId = window.requestAnimationFrame(syncReveal);
    };

    const onScroll = () => {
      if (!isStickyMode) return;
      if (
        curtainBottomDoc > cachedVh + 120 &&
        window.scrollY + cachedVh - curtainBottomDoc <= -WARMUP_MARGIN &&
        footerEl.dataset.curtainState === "dormant" &&
        lastRevealStr === "0"
      ) {
        return;
      }
      scheduleSync();
    };

    const onResize = () => {
      const nextWidth = window.innerWidth;
      const nextHeight = window.innerHeight;
      const widthChanged = Math.abs(nextWidth - lastWinWidth) >= 2;
      const heightChangedBig = Math.abs(nextHeight - lastWinHeight) >= 120;
      if (!widthChanged && !heightChangedBig) {
        cachedVh = nextHeight;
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

    const onVisibilityOrPageHide = () => {
      if (document.hidden && rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      } else if (!document.hidden) {
        scheduleSync();
      }
    };

    const onPageHide = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const onFontsOrLoad = () => {
      evaluateMode();
      syncReveal();
    };

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(() => {
        const nextWidth = window.innerWidth;
        const nextFooterHeight = footerEl.offsetHeight;
        const nextCurtainBottom = Math.round(curtainEl.getBoundingClientRect().bottom + window.scrollY);
        if (
          Math.abs(nextWidth - lastWinWidth) >= 2 ||
          Math.abs(nextFooterHeight - lastFooterHeight) >= 12 ||
          Math.abs(nextCurtainBottom - curtainBottomDoc) >= 4
        ) {
          lastWinWidth = nextWidth;
          evaluateMode();
          syncReveal();
        }
      });
      resizeObserver.observe(footerEl);
      resizeObserver.observe(curtainEl);
    }

    let visibilityObserver: IntersectionObserver | null = null;
    const footerTriggerEl =
      curtainEl.querySelector<HTMLElement>("#contact") ?? curtainEl.lastElementChild;
    if (typeof IntersectionObserver !== "undefined" && footerTriggerEl) {
      visibilityObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          if (entry.isIntersecting) {
            measureLayout();
            footerNearViewport = true;
          } else {
            footerNearViewport = false;
          }
          syncReveal();
        },
        { rootMargin: `${WARMUP_MARGIN}px 0px` }
      );
      visibilityObserver.observe(footerTriggerEl);
    }

    evaluateMode();
    syncReveal();

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    window.addEventListener("load", onFontsOrLoad, { passive: true });
    window.addEventListener("pagehide", onPageHide, { passive: true });
    document.addEventListener("visibilitychange", onVisibilityOrPageHide);
    document.fonts?.ready.then(onFontsOrLoad);
    reducedQuery.addEventListener("change", onReducedChange);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("load", onFontsOrLoad);
      window.removeEventListener("pagehide", onPageHide);
      document.removeEventListener("visibilitychange", onVisibilityOrPageHide);
      reducedQuery.removeEventListener("change", onReducedChange);
      resizeObserver?.disconnect();
      visibilityObserver?.disconnect();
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
      <div className={styles.ambientAura} aria-hidden="true" />
      <div className={styles.subtleGrid} aria-hidden="true" />

      <div className={styles.footerInner}>
        {/* Calm, minimal editorial band unified across mobile and desktop */}
        <div className={styles.upperStage}>
          <div className="wrap">
            <div className={styles.upperGrid} data-footer-editorial>
              <div className={styles.leadCol}>
                <p className={styles.statement}>{formattedDescription}</p>
                <a className={styles.emailLink} href={`mailto:${email}`}>
                  {email}
                </a>
                {organizerLogoSrc ? (
                  <img
                    src={organizerLogoSrc}
                    alt={organizerLogoAlt ?? "Organizers"}
                    className={styles.organizerLogo}
                    loading="lazy"
                    decoding="async"
                  />
                ) : null}
              </div>

              <div className={styles.metaCols}>
                <div className={styles.connectCol}>
                  <span className={styles.colLabel}>Connect</span>
                  <ul className={styles.linkList} aria-label="Social links">
                    {socials.map((item) => (
                      <li key={item.platform}>
                        <a
                          href={item.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={styles.metaLink}
                          aria-label={item.label}
                          title={item.label}
                        >
                          <span>{item.label}</span>
                          <ArrowUpRightIcon className={styles.linkArrow} />
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className={styles.locationCol}>
                  <span className={styles.colLabel}>Location</span>
                  <p className={styles.address}>
                    {addressLines.map((line, index) => (
                      <span key={line}>
                        {line}
                        {index < addressLines.length - 1 ? <br /> : null}
                      </span>
                    ))}
                  </p>
                  <span className={styles.dateMeta}>
                    Finals · {EVENT_FINAL_DATE_LABEL}
                  </span>
                  <a
                    className={`${styles.metaLink} ${styles.topLink}`}
                    href="#home"
                    aria-label="Back to top"
                  >
                    <span>Back to top</span>
                    <ArrowUpRightIcon className={styles.linkArrow} />
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Monumental bottom wordmark marquee & quiet legal bar */}
        <div className={styles.bottomStage}>
          <div className={styles.megaViewport} aria-hidden="true" data-footer-mega>
            <div className={styles.megaTrack}>
              <div className={styles.megaGroup}>
                <span className={styles.megaItem}>
                  <span className={styles.megaWordmark}>
                    {megaWordmark}&#123;Tech&#125;
                  </span>
                  <span className={styles.megaReg}>R</span>
                </span>
                <span className={styles.megaDot}>·</span>
                <span className={`${styles.megaItem} ${styles.megaSecondary}`}>
                  <span className={styles.megaWordmark}>
                    {megaWordmark}&#123;Tech&#125;
                  </span>
                  <span className={styles.megaReg}>R</span>
                </span>
                <span className={`${styles.megaDot} ${styles.megaSecondary}`}>·</span>
              </div>
              <div className={styles.megaGroup} data-mega-clone>
                <span className={styles.megaItem}>
                  <span className={styles.megaWordmark}>
                    {megaWordmark}&#123;Tech&#125;
                  </span>
                  <span className={styles.megaReg}>R</span>
                </span>
                <span className={styles.megaDot}>·</span>
                <span className={`${styles.megaItem} ${styles.megaSecondary}`}>
                  <span className={styles.megaWordmark}>
                    {megaWordmark}&#123;Tech&#125;
                  </span>
                  <span className={styles.megaReg}>R</span>
                </span>
                <span className={`${styles.megaDot} ${styles.megaSecondary}`}>·</span>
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
                <button
                  type="button"
                  className={styles.gfxBtn}
                  onClick={handleCycleGraphics}
                  data-graphics-toggle
                  data-graphics-pref={graphicsPreference}
                  data-graphics-active={graphicsTier}
                  aria-label={`Graphics mode: ${graphicsPreference} (active tier: ${graphicsTier}). Click to cycle Auto, Standard, Lite.`}
                  title={`Graphics: ${graphicsPreference} (active: ${graphicsTier})`}
                >
                  {gfxLabel}
                </button>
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
