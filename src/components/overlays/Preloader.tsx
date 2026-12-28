"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useSiteExperience } from "@/components/layout/SiteExperienceProvider";
import { REDUCED_MOTION_QUERY } from "@/hooks/useMediaQuery";
import styles from "./Preloader.module.css";

interface PreloaderProps {
  logoSrc: string;
}

const STRIP_EXIT_DELAYS = [0, 95, 35, 140, 60, 165, 25, 115, 75, 150] as const;
const WORDMARK_CHARS = Array.from("INSPIHER{TECH}");

type PreloaderPhase = "loading" | "exiting" | "removed";

export function Preloader({ logoSrc }: PreloaderProps) {
  void logoSrc;
  const { onPreloaderStart } = useSiteExperience();
  const [phase, setPhase] = useState<PreloaderPhase>("loading");
  const [percent, setPercent] = useState(0);
  const [scale, setScale] = useState(0);
  const completedRef = useRef(false);

  useEffect(() => {
    if (completedRef.current) return;

    const reducedMotion = window.matchMedia(REDUCED_MOTION_QUERY).matches;
    let cancelled = false;
    let rafId = 0;
    let startIntroTimer: number | null = null;
    let removeTimer: number | null = null;
    let readyTimeoutId: number | null = null;
    let failsafeTimerId: number | null = null;

    const leavePre = () => {
      if (cancelled || completedRef.current) return;
      completedRef.current = true;
      setPercent(100);
      setScale(1);
      setPhase("exiting");

      // Fire Hero intro right as the horizontal shutter strips slice open
      startIntroTimer = window.setTimeout(() => {
        if (!cancelled) {
          onPreloaderStart();
        }
      }, 110);

      removeTimer = window.setTimeout(() => {
        if (!cancelled) {
          setPhase("removed");
        }
      }, 620);
    };

    if (reducedMotion) {
      completedRef.current = true;
      rafId = window.requestAnimationFrame(() => {
        if (cancelled) return;
        setPhase("removed");
        onPreloaderStart();
      });
      return () => {
        cancelled = true;
        if (rafId) window.cancelAnimationFrame(rafId);
      };
    }

    const startTime = performance.now();
    let ready = false;

    const loadPromise = new Promise<void>((resolve) => {
      if (document.readyState === "complete") {
        resolve();
      } else {
        window.addEventListener("load", () => resolve(), { once: true });
      }
    });

    const fontsReady = document.fonts ? document.fonts.ready : Promise.resolve();

    Promise.race([
      Promise.all([fontsReady, loadPromise]),
      new Promise<void>((resolve) => {
        readyTimeoutId = window.setTimeout(resolve, 2200);
      }),
    ]).then(() => {
      ready = true;
    });

    // Hard failsafe guarantees the shutter always clears
    failsafeTimerId = window.setTimeout(() => {
      ready = true;
      leavePre();
    }, 4500);

    const tick = () => {
      if (cancelled || completedRef.current) return;
      const elapsedRatio = Math.min(1, (performance.now() - startTime) / 1050);
      const progress = ready ? elapsedRatio : Math.min(elapsedRatio, 0.92);
      setScale(progress);
      setPercent(Math.round(progress * 100));

      if (ready && elapsedRatio >= 1) {
        leavePre();
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      if (startIntroTimer !== null) window.clearTimeout(startIntroTimer);
      if (removeTimer !== null) window.clearTimeout(removeTimer);
      if (readyTimeoutId !== null) window.clearTimeout(readyTimeoutId);
      if (failsafeTimerId !== null) window.clearTimeout(failsafeTimerId);
    };
  }, [onPreloaderStart]);

  if (phase === "removed") {
    return null;
  }

  return (
    <div className={styles.pre} data-phase={phase} aria-hidden="true" data-preloader>
      <div className={styles.strips}>
        {STRIP_EXIT_DELAYS.map((exitDelay, index) => (
          <div
            key={index}
            className={styles.strip}
            style={
              {
                top: `${index * 10}%`,
                height: "10.4%",
                "--dir": index % 2 === 0 ? -1 : 1,
                "--exit-delay": `${exitDelay}ms`,
              } as CSSProperties
            }
          />
        ))}
      </div>

      <div className={styles.preGrid} />

      <div className={styles.center}>
        <div className={styles.wordmark}>
          {WORDMARK_CHARS.map((ch, index) => (
            <span
              key={index}
              className={styles.char}
              data-first={index === 0 ? "1" : undefined}
              data-accent={index >= 8 ? "1" : undefined}
              data-char={ch}
              style={{ "--char-delay": `${40 + index * 32}ms` } as CSSProperties}
            >
              {ch}
            </span>
          ))}
        </div>

        <div className={styles.metaRow}>
          <span className={styles.versionPill}>V5.0</span>
          <span className={styles.metaTag}>AGENTIC AI · SLTC</span>
          <span className={styles.metaPct}>{String(percent).padStart(2, "0")}%</span>
        </div>
      </div>

      <div className={styles.barWrap}>
        <span className={styles.barFill} style={{ transform: `scaleX(${scale})` }} />
      </div>
    </div>
  );
}
