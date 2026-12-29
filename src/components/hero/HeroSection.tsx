"use client";

import { Fragment, useEffect, useRef } from "react";
import { ArrowUpRightIcon } from "@/components/layout/Icons";
import { useSiteExperience } from "@/components/layout/SiteExperienceProvider";
import { REDUCED_MOTION_QUERY } from "@/hooks/useMediaQuery";
import type { HeroData } from "@/types/site";
import { CountdownCard } from "./CountdownCard";
import styles from "./HeroSection.module.css";

interface HeroSectionProps {
  data: HeroData;
}

const SLICE_BANDS = [0, 1, 2, 3, 4] as const;

export function HeroSection({ data }: HeroSectionProps) {
  const { welcomeAudio } = useSiteExperience();
  const { isSpeaking, toggleSpeak } = welcomeAudio;
  const heroRef = useRef<HTMLElement | null>(null);

  const headlineChars = Array.from(data.headline);

  useEffect(() => {
    const heroEl = heroRef.current;
    if (!heroEl) return;

    const reducedQuery = window.matchMedia(REDUCED_MOTION_QUERY);
    if (reducedQuery.matches) return;

    let tx = 0;
    let ty = 0;
    let cx = 0;
    let cy = 0;
    let targetAmp = 0;
    let curAmp = 0;
    let rafId = 0;
    let lastTs = 0;

    const clamp = (value: number) => Math.max(-1, Math.min(1, value));

    const writeVars = () => {
      heroEl.style.setProperty("--plx-x", cx.toFixed(4));
      heroEl.style.setProperty("--plx-y", cy.toFixed(4));
      heroEl.style.setProperty("--veil-x", `${(50 + cx * 36).toFixed(2)}%`);
      heroEl.style.setProperty("--veil-y", `${(44 + cy * 30).toFixed(2)}%`);
      heroEl.style.setProperty("--veil-on", curAmp.toFixed(4));
    };

    const tick = (ts: number) => {
      const dt = lastTs ? Math.min(64, ts - lastTs) : 16;
      lastTs = ts;
      const alpha = 1 - Math.exp(-dt / 220);

      cx += (tx - cx) * alpha;
      cy += (ty - cy) * alpha;
      curAmp += (targetAmp - curAmp) * alpha;
      writeVars();

      if (Math.hypot(tx - cx, ty - cy) < 0.001 && Math.abs(targetAmp - curAmp) < 0.005) {
        cx = tx;
        cy = ty;
        curAmp = targetAmp;
        writeVars();
        rafId = 0;
        lastTs = 0;
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    const wake = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const setTargetFromPoint = (clientX: number, clientY: number, amp: number) => {
      const vw = Math.max(1, window.innerWidth);
      const vh = Math.max(1, window.innerHeight);
      tx = clamp((clientX / vw - 0.5) * 2);
      ty = clamp((clientY / vh - 0.5) * 2);
      targetAmp = amp;
      wake();
    };

    const resetTarget = () => {
      tx = 0;
      ty = 0;
      targetAmp = 0;
      wake();
    };

    const onPointerMove = (event: PointerEvent) => {
      const amp = event.pointerType === "mouse" ? 0.72 : 1;
      setTargetFromPoint(event.clientX, event.clientY, amp);
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === "mouse") return;
      setTargetFromPoint(event.clientX, event.clientY, 1);
    };

    const onPointerRelease = () => {
      resetTarget();
    };

    const onTouch = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (!touch) return;
      setTargetFromPoint(touch.clientX, touch.clientY, 1);
    };

    const onTouchEnd = () => {
      resetTarget();
    };

    heroEl.addEventListener("pointermove", onPointerMove, { passive: true });
    heroEl.addEventListener("pointerdown", onPointerDown, { passive: true });
    heroEl.addEventListener("pointerup", onPointerRelease, { passive: true });
    heroEl.addEventListener("pointercancel", onPointerRelease, { passive: true });
    heroEl.addEventListener("pointerleave", onPointerRelease, { passive: true });
    heroEl.addEventListener("touchstart", onTouch, { passive: true });
    heroEl.addEventListener("touchmove", onTouch, { passive: true });
    heroEl.addEventListener("touchend", onTouchEnd, { passive: true });
    heroEl.addEventListener("touchcancel", onTouchEnd, { passive: true });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      heroEl.removeEventListener("pointermove", onPointerMove);
      heroEl.removeEventListener("pointerdown", onPointerDown);
      heroEl.removeEventListener("pointerup", onPointerRelease);
      heroEl.removeEventListener("pointercancel", onPointerRelease);
      heroEl.removeEventListener("pointerleave", onPointerRelease);
      heroEl.removeEventListener("touchstart", onTouch);
      heroEl.removeEventListener("touchmove", onTouch);
      heroEl.removeEventListener("touchend", onTouchEnd);
      heroEl.removeEventListener("touchcancel", onTouchEnd);
      heroEl.style.removeProperty("--plx-x");
      heroEl.style.removeProperty("--plx-y");
      heroEl.style.removeProperty("--veil-x");
      heroEl.style.removeProperty("--veil-y");
      heroEl.style.removeProperty("--veil-on");
    };
  }, []);

  return (
    <section ref={heroRef} className={styles.hero} id="home">
      <div className={styles.first} data-hero-first>
        <div className={styles.stageBg} aria-hidden="true" data-hero-stage-bg>
          <div className={styles.touchVeil} data-hero-touch-veil />
        </div>
        <div className={styles.lock} data-hero-lock>
          <h1 aria-label={data.ariaLabel}>
            <span className={styles.kicker} aria-hidden="true" data-hero-kicker>
              <i className={styles.leadLine} data-kicker-lead-line />
              <b>{data.kickerLead}</b>
              <i />
              <small>{data.kickerMotto}</small>
            </span>
            <span className={styles.wordStage} data-hero-wordstage>
              <span className={styles.giant} aria-hidden="true" data-hero-giant>
                {headlineChars.map((ch, idx) => (
                  <Fragment key={`g-${idx}`}>
                    <i aria-hidden="true">{ch}</i>
                    {idx === 1 ? (
                      <i className={styles.br} aria-hidden="true" data-giant-br />
                    ) : null}
                  </Fragment>
                ))}
              </span>
              <span className={styles.tick} aria-hidden="true" data-hero-tick>
                <b>{data.headline}</b>
                <b>{data.headline}</b>
              </span>
              <span className={styles.sliceLayer} aria-hidden="true" data-hero-slices>
                {SLICE_BANDS.map((band) => (
                  <span
                    key={`sl-${band}`}
                    className={`${styles.sliceBand} ${styles[`sliceBand${band}`]}`}
                    data-hero-slice={band}
                  >
                    <span className={styles.sliceDesktop}>
                      {headlineChars.map((ch, idx) => (
                        <Fragment key={`sd-${band}-${idx}`}>
                          <i>{ch}</i>
                          {idx === 1 ? <i className={styles.br} /> : null}
                        </Fragment>
                      ))}
                    </span>
                    <span className={styles.sliceMobile}>{data.headline}</span>
                  </span>
                ))}
              </span>
              <span className={styles.sheenLayer} aria-hidden="true" data-hero-sheen>
                <span className={styles.sheenDesktop}>
                  {headlineChars.map((ch, idx) => (
                    <Fragment key={`sh-${idx}`}>
                      <i>{ch}</i>
                      {idx === 1 ? <i className={styles.br} /> : null}
                    </Fragment>
                  ))}
                </span>
                <span className={styles.sheenMobile}>{data.headline}</span>
              </span>
            </span>
          </h1>
          <div className={styles.echo} aria-hidden="true" data-hero-echo>
            {headlineChars.map((ch, idx) => (
              <i key={`e1-${idx}`}>{ch}</i>
            ))}
          </div>
          <div className={styles.echo} aria-hidden="true" data-hero-echo>
            {headlineChars.map((ch, idx) => (
              <i key={`e2-${idx}`}>{ch}</i>
            ))}
          </div>
        </div>

        <div className={styles.room}>
          <div className={styles.mloop} aria-hidden="true" data-hero-mloop>
            <p>
              <b>{data.headline}</b>
              <b>{data.headline}</b>
            </p>
            <p>
              <b>{data.headline}</b>
              <b>{data.headline}</b>
            </p>
          </div>
          <div className="anchor" data-anchor="hero">
            <picture>
              <source
                media="(max-aspect-ratio: 6/5) and (max-width: 768px)"
                srcSet={data.portrait.mobileChestSrc}
                type="image/webp"
              />
              <img
                data-bust
                src={data.portrait.bustSrc}
                id="face"
                alt={data.portrait.bustAlt}
                decoding="async"
                fetchPriority="high"
              />
            </picture>
          </div>
        </div>

        <div className={styles.intro} data-hero-intro>
          <div className={styles.acts}>
            <button
              className="btn"
              type="button"
              data-speak
              aria-pressed={isSpeaking}
              onClick={toggleSpeak}
            >
              <span className="eq" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              <span>{isSpeaking ? data.stopLabel : data.playLabel}</span>
            </button>
            <a className="btn ghost" href={data.roadmapCta.href}>
              {data.roadmapCta.label} <ArrowUpRightIcon />
            </a>
          </div>
        </div>

        <CountdownCard
          variant="console"
          title={data.countdownTitle}
          targetIso={data.countdownTargetIso}
          dateLabel={data.countdownDateLabel}
          playLabel={data.playLabel}
          stopLabel={data.stopLabel}
          roadmapCta={data.roadmapCta}
        />
      </div>

      <div className={styles.band}>
        <div className={`${styles.side} ${styles.hcopy}`} data-hero-hcopy>
          <div className={styles.hcopyHead}>
            <span className={styles.pill}>
              <b>{data.pillVersion}</b>
              {data.pillLabel}
            </span>
            <p>{data.introCopy}</p>
          </div>
          <div className={styles.acts}>
            <button
              className="btn"
              type="button"
              data-speak
              aria-pressed={isSpeaking}
              onClick={toggleSpeak}
            >
              <span className="eq" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              <span>{isSpeaking ? data.stopLabel : data.playLabel}</span>
            </button>
            <a className="btn ghost" href={data.roadmapCta.href}>
              {data.roadmapCta.label} <ArrowUpRightIcon />
            </a>
          </div>
          <div className={styles.org} data-hero-org>
            <span>{data.organizedByLabel}</span>
            <div className={styles.orgLogos}>
              <img
                src={data.organizerLogoSrc}
                alt={data.organizerLogoAlt}
                decoding="async"
              />
            </div>
          </div>
        </div>

        <CountdownCard
          variant="desktop"
          title={data.countdownTitle}
          targetIso={data.countdownTargetIso}
          dateLabel={data.countdownDateLabel}
          phaseLabel={data.countdownPhaseLabel}
          sideClassName={styles.side}
          hideInBandClassName={styles.hideInBand}
        />
      </div>
    </section>
  );
}
