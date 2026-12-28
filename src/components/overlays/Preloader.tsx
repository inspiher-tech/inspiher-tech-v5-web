"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useSiteExperience } from "@/components/layout/SiteExperienceProvider";
import { REDUCED_MOTION_QUERY } from "@/hooks/useMediaQuery";
import styles from "./Preloader.module.css";

interface PreloaderProps {
  logoSrc: string;
}

const STRIP_EXIT_DELAYS = [18, 124, 52, 166, 84, 142, 6, 108, 64, 154] as const;
const WORDMARK_CHARS = Array.from("INSPIHER{TECH}");

type PreloaderPhase = "loading" | "exiting" | "removed";

export function Preloader({ logoSrc }: PreloaderProps) {
  void logoSrc;
  const { onPreloaderStart } = useSiteExperience();
  const [phase, setPhase] = useState<PreloaderPhase>("loading");
  const [scale, setScale] = useState(0);
  const completedRef = useRef(false);

  useEffect(() => {
    if (completedRef.current) return;

    const reducedMotion = window.matchMedia(REDUCED_MOTION_QUERY).matches;
    let cancelled = false;
    let rafId = 0;
    let finishRafId = 0;
    let startIntroTimer: number | null = null;
    let removeTimer: number | null = null;
    let readyTimeoutId: number | null = null;
    let minDurationTimerId: number | null = null;
    let failsafeTimerId: number | null = null;

    const leavePre = () => {
      if (cancelled || completedRef.current) return;
      completedRef.current = true;
      setScale(1);
      setPhase("exiting");

      startIntroTimer = window.setTimeout(() => {
        if (!cancelled) {
          onPreloaderStart();
        }
      }, 100);

      removeTimer = window.setTimeout(() => {
        if (!cancelled) {
          setPhase("removed");
        }
      }, 520);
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
    let barFinishing = false;

    const sweep = () => {
      if (cancelled || completedRef.current || barFinishing) return;
      const t = Math.min(1, (performance.now() - startTime) / 520);
      const eased = 1 - Math.pow(1 - t, 2.2);
      setScale(eased * 0.8);
      if (t < 1) {
        rafId = window.requestAnimationFrame(sweep);
      }
    };
    rafId = window.requestAnimationFrame(sweep);

    const loadPromise = new Promise<void>((resolve) => {
      if (document.readyState === "complete") {
        resolve();
      } else {
        window.addEventListener("load", () => resolve(), { once: true });
      }
    });

    const fontsPromise = document.fonts
      ? Promise.all([
        document.fonts.load('400 40px "Silkscreen"').catch(() => undefined),
        document.fonts.ready,
      ])
      : Promise.resolve();

    const minDurationPromise = new Promise<void>((resolve) => {
      minDurationTimerId = window.setTimeout(resolve, 740);
    });

    const readyRace = Promise.race([
      Promise.all([fontsPromise, loadPromise]),
      new Promise<void>((resolve) => {
        readyTimeoutId = window.setTimeout(resolve, 2200);
      }),
    ]);

    failsafeTimerId = window.setTimeout(() => {
      leavePre();
    }, 4500);

    Promise.all([readyRace, minDurationPromise]).then(() => {
      if (cancelled || completedRef.current) return;
      barFinishing = true;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }

      const finishStart = performance.now();
      const finishBar = () => {
        if (cancelled || completedRef.current) return;
        const t = Math.min(1, (performance.now() - finishStart) / 90);
        setScale(0.8 + t * 0.2);
        if (t < 1) {
          finishRafId = window.requestAnimationFrame(finishBar);
        } else {
          leavePre();
        }
      };
      finishRafId = window.requestAnimationFrame(finishBar);
    });

    return () => {
      cancelled = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      if (finishRafId) window.cancelAnimationFrame(finishRafId);
      if (startIntroTimer !== null) window.clearTimeout(startIntroTimer);
      if (removeTimer !== null) window.clearTimeout(removeTimer);
      if (readyTimeoutId !== null) window.clearTimeout(readyTimeoutId);
      if (minDurationTimerId !== null) window.clearTimeout(minDurationTimerId);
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
                height: "10.3%",
                "--dir": index % 2 === 0 ? -1 : 1,
                "--exit-delay": `${exitDelay}ms`,
              } as CSSProperties
            }
          />
        ))}
      </div>

      <div className={styles.wordmark}>
        {WORDMARK_CHARS.map((ch, index) => (
          <span
            key={index}
            className={styles.char}
            data-first={index === 0 ? "1" : undefined}
            data-accent={index >= 8 ? "1" : undefined}
            data-char={ch}
            style={{ "--char-delay": `${40 + index * 38}ms` } as CSSProperties}
          >
            {ch}
          </span>
        ))}
      </div>

      <div className={styles.bar} style={{ transform: `scaleX(${scale})` }} />
    </div>
  );
}
