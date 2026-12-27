"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpRightIcon } from "@/components/layout/Icons";
import { useSiteExperience } from "@/components/layout/SiteExperienceProvider";
import { useCountdown } from "@/hooks/useCountdown";
import type { NavLinkItem } from "@/types/site";
import { WelcomeCaption } from "./WelcomeCaption";
import styles from "./CountdownCard.module.css";

interface CountdownCardProps {
  variant: "console" | "desktop";
  title: string;
  targetIso: string;
  dateLabel: string;
  phaseLabel?: string;
  playLabel?: string;
  stopLabel?: string;
  roadmapCta?: NavLinkItem;
  sideClassName?: string;
  hideInBandClassName?: string;
}

export function CountdownCard({
  variant,
  title,
  targetIso,
  dateLabel,
  phaseLabel,
  playLabel = "Play welcome",
  stopLabel = "Stop welcome",
  roadmapCta,
  sideClassName = "",
  hideInBandClassName = "",
}: CountdownCardProps) {
  const asideRef = useRef<HTMLElement | null>(null);
  const [isInView, setIsInView] = useState(true);

  useEffect(() => {
    const el = asideRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        setIsInView(entry.isIntersecting);
      },
      { rootMargin: "120px 0px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const countdown = useCountdown(targetIso, isInView);
  const { welcomeAudio } = useSiteExperience();
  const { isSpeaking, isDocked, toggleSpeak } = welcomeAudio;

  const isConsole = variant === "console";
  const isTalkingDocked = isConsole && isSpeaking && isDocked;

  const className = isConsole
    ? `${styles.console} ${isTalkingDocked ? styles.talking : ""}`
    : `${sideClassName} ${styles.count} ${hideInBandClassName}`;

  const units = [
    { value: countdown?.days ?? "--", label: "Days" },
    { value: countdown?.hours ?? "--", label: "Hrs" },
    { value: countdown?.minutes ?? "--", label: "Min" },
    { value: countdown?.seconds ?? "--", label: "Sec" },
  ];

  return (
    <aside
      ref={asideRef}
      className={className}
      aria-label="Countdown to the final"
      data-hero-console={isConsole ? true : undefined}
      data-hero-count={!isConsole ? true : undefined}
    >
      {isConsole ? <WelcomeCaption docked /> : null}
      <header>
        {isConsole ? (
          <>
            <span className={styles.consoleTitle}>{title}</span>
            <span className={styles.consoleDate}>{dateLabel}</span>
          </>
        ) : (
          <h2>{title}</h2>
        )}
      </header>
      <div className={styles.nums}>
        {units.map((unit) => (
          <div key={unit.label}>
            <b>{unit.value}</b>
            <span>{unit.label}</span>
          </div>
        ))}
      </div>
      {isConsole && roadmapCta ? (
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
            <span>{isSpeaking ? stopLabel : playLabel}</span>
          </button>
          <a className="btn ghost" href={roadmapCta.href}>
            {roadmapCta.label} <ArrowUpRightIcon />
          </a>
        </div>
      ) : (
        <p>
          <strong>{dateLabel}</strong> · {phaseLabel}
        </p>
      )}
    </aside>
  );
}
