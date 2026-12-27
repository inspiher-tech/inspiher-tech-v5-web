"use client";

import { Fragment } from "react";
import { ArrowUpRightIcon } from "@/components/layout/Icons";
import { useSiteExperience } from "@/components/layout/SiteExperienceProvider";
import type { HeroData } from "@/types/site";
import { CountdownCard } from "./CountdownCard";
import styles from "./HeroSection.module.css";

interface HeroSectionProps {
  data: HeroData;
}

export function HeroSection({ data }: HeroSectionProps) {
  const { welcomeAudio } = useSiteExperience();
  const { isSpeaking, toggleSpeak } = welcomeAudio;

  const headlineChars = Array.from(data.headline);

  return (
    <section className={styles.hero} id="home">
      <div className={styles.first} data-hero-first>
        <div className={styles.lock} data-hero-lock>
          <h1 aria-label={data.ariaLabel}>
            <span className={styles.kicker} aria-hidden="true" data-hero-kicker>
              <i className={styles.leadLine} data-kicker-lead-line />
              <b>{data.kickerLead}</b>
              <i />
              <small>{data.kickerMotto}</small>
            </span>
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
