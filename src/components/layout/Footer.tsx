"use client";

import { useEffect, useRef } from "react";
import type { DeveloperCredit, SocialLink } from "@/config/socials";
import { EVENT_FINAL_DATE_LABEL } from "@/data/eventConfig";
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

  const { isOverlayBlockingContent } = useSiteExperience();
  const footerRef = useRef<HTMLElement | null>(null);
  const auraRef = useRef<HTMLDivElement | null>(null);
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
    let isStickyMode = true;

    const evaluateMode = () => {
      if (reducedQuery.matches) {
        isStickyMode = false;
        setStaticInteractive();
        return;
      }
      const fitsViewport = footerEl.offsetHeight <= window.innerHeight + 8;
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

  useEffect(() => {
    const footerEl = footerRef.current;
    const auraEl = auraRef.current;
    if (!footerEl || !auraEl) return;

    const reducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reducedQuery.matches) return;

    let cachedRect = footerEl.getBoundingClientRect();
    let homeX = cachedRect.width * 0.5;
    let homeY = cachedRect.height * 0.74;
    let curX = homeX;
    let curY = homeY;
    let targetX = homeX;
    let targetY = homeY;
    let curOpacity = 0.55;
    let targetOpacity = 0.55;
    let rafId = 0;

    const refreshRect = () => {
      cachedRect = footerEl.getBoundingClientRect();
      homeX = cachedRect.width * 0.5;
      homeY = cachedRect.height * 0.74;
    };

    const applyTransform = () => {
      auraEl.style.transform = `translate3d(${curX.toFixed(1)}px, ${curY.toFixed(1)}px, 0) translate(-50%, -50%)`;
      auraEl.style.opacity = curOpacity.toFixed(3);
    };

    const step = () => {
      curX += (targetX - curX) * 0.065;
      curY += (targetY - curY) * 0.065;
      curOpacity += (targetOpacity - curOpacity) * 0.06;
      applyTransform();

      const dist = Math.hypot(targetX - curX, targetY - curY);
      const opDiff = Math.abs(targetOpacity - curOpacity);
      if (dist < 0.35 && opDiff < 0.005) {
        curX = targetX;
        curY = targetY;
        curOpacity = targetOpacity;
        applyTransform();
        rafId = 0;
        return;
      }
      rafId = window.requestAnimationFrame(step);
    };

    const wake = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(step);
      }
    };

    const setTargetFromClient = (clientX: number, clientY: number) => {
      if (!cachedRect.width || !cachedRect.height) refreshRect();
      targetX = Math.max(0, Math.min(cachedRect.width, clientX - cachedRect.left));
      targetY = Math.max(0, Math.min(cachedRect.height, clientY - cachedRect.top));
      targetOpacity = 1;
      wake();
    };

    const driftHome = () => {
      targetX = homeX;
      targetY = homeY;
      targetOpacity = 0.55;
      wake();
    };

    const onPointerEnter = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      refreshRect();
      setTargetFromClient(event.clientX, event.clientY);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      setTargetFromClient(event.clientX, event.clientY);
    };

    const onPointerLeave = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      driftHome();
    };

    const onTouchStart = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (!touch) return;
      refreshRect();
      setTargetFromClient(touch.clientX, touch.clientY);
    };

    const onTouchMove = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (!touch) return;
      setTargetFromClient(touch.clientX, touch.clientY);
    };

    const onTouchEnd = () => {
      driftHome();
    };

    const onResize = () => {
      refreshRect();
      if (targetOpacity <= 0.6) {
        targetX = homeX;
        targetY = homeY;
        wake();
      }
    };

    applyTransform();

    footerEl.addEventListener("pointerenter", onPointerEnter, { passive: true });
    footerEl.addEventListener("pointermove", onPointerMove, { passive: true });
    footerEl.addEventListener("pointerleave", onPointerLeave, { passive: true });
    footerEl.addEventListener("touchstart", onTouchStart, { passive: true });
    footerEl.addEventListener("touchmove", onTouchMove, { passive: true });
    footerEl.addEventListener("touchend", onTouchEnd, { passive: true });
    footerEl.addEventListener("touchcancel", onTouchEnd, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      footerEl.removeEventListener("pointerenter", onPointerEnter);
      footerEl.removeEventListener("pointermove", onPointerMove);
      footerEl.removeEventListener("pointerleave", onPointerLeave);
      footerEl.removeEventListener("touchstart", onTouchStart);
      footerEl.removeEventListener("touchmove", onTouchMove);
      footerEl.removeEventListener("touchend", onTouchEnd);
      footerEl.removeEventListener("touchcancel", onTouchEnd);
      window.removeEventListener("resize", onResize);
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
      <div ref={auraRef} className={styles.ambientAura} aria-hidden="true" />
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
