"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useSiteExperience } from "@/components/layout/SiteExperienceProvider";
import { REDUCED_MOTION_QUERY } from "@/hooks/useMediaQuery";
import styles from "./Preloader.module.css";

interface PreloaderProps {
  logoSrc: string;
  preloadAssets?: readonly string[];
}

const STRIP_EXIT_DELAYS = [18, 124, 52, 166, 84, 142, 6, 108, 64, 154] as const;
const WORDMARK_CHARS = Array.from("INSPIHER{TECH}");

type PreloaderPhase = "loading" | "exiting" | "removed";

function preloadImageAsset(src: string): Promise<void> {
  return new Promise<void>((resolve) => {
    const img = new Image();
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    img.decoding = "async";
    img.onload = () => {
      if (typeof img.decode === "function") {
        img.decode().catch(() => undefined).finally(done);
      } else {
        done();
      }
    };
    img.onerror = done;
    img.src = src;
    if (img.complete) {
      if (typeof img.decode === "function") {
        img.decode().catch(() => undefined).finally(done);
      } else {
        done();
      }
    }
  });
}

export function Preloader({ logoSrc, preloadAssets = [] }: PreloaderProps) {
  const { onPreloaderStart } = useSiteExperience();
  const [phase, setPhase] = useState<PreloaderPhase>("loading");
  const [scale, setScale] = useState(0);
  const completedRef = useRef(false);

  useEffect(() => {
    if (completedRef.current) return;

    // Always start refreshes and preloader reveals from the hero at the top.
    if ("scrollRestoration" in window.history) {
      window.history.scrollRestoration = "manual";
    }
    if (window.location.hash && window.location.hash !== "#privacy") {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;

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
      window.scrollTo(0, 0);
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
      setScale(1);
      setPhase("exiting");

      startIntroTimer = window.setTimeout(() => {
        if (!cancelled) {
          onPreloaderStart();
        }
      }, 40);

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

    const uniqueAssets = Array.from(new Set([logoSrc, ...preloadAssets].filter(Boolean)));
    const totalUnits = uniqueAssets.length + 2; // images + fonts + window load
    let loadedUnits = 0;
    let displayedScale = 0;
    let barFinishing = false;
    const startTime = performance.now();

    const markLoaded = () => {
      loadedUnits = Math.min(totalUnits, loadedUnits + 1);
    };

    const tickProgress = () => {
      if (cancelled || completedRef.current || barFinishing) return;
      const elapsedRatio = Math.min(1, (performance.now() - startTime) / 700);
      const assetRatio = totalUnits > 0 ? loadedUnits / totalUnits : 1;
      const targetScale = Math.min(0.92, Math.max(elapsedRatio * 0.35, assetRatio * 0.92));
      displayedScale += (targetScale - displayedScale) * 0.16;
      setScale(displayedScale);
      rafId = window.requestAnimationFrame(tickProgress);
    };
    rafId = window.requestAnimationFrame(tickProgress);

    const loadPromise = new Promise<void>((resolve) => {
      if (document.readyState === "complete") {
        markLoaded();
        resolve();
      } else {
        window.addEventListener(
          "load",
          () => {
            markLoaded();
            resolve();
          },
          { once: true }
        );
      }
    });

    const fontsPromise = document.fonts
      ? Promise.all([
          document.fonts.load('400 40px "Silkscreen"').catch(() => undefined),
          document.fonts.load('400 100px "Shock"').catch(() => undefined),
          document.fonts.ready,
        ]).then(() => {
          markLoaded();
        })
      : Promise.resolve().then(() => {
          markLoaded();
        });

    const assetsPromise = Promise.all(
      uniqueAssets.map((src) => preloadImageAsset(src).then(markLoaded))
    );

    const minDurationPromise = new Promise<void>((resolve) => {
      minDurationTimerId = window.setTimeout(resolve, 740);
    });

    const readyRace = Promise.race([
      Promise.all([fontsPromise, loadPromise, assetsPromise]),
      new Promise<void>((resolve) => {
        readyTimeoutId = window.setTimeout(resolve, 4200);
      }),
    ]);

    failsafeTimerId = window.setTimeout(() => {
      leavePre();
    }, 5500);

    Promise.all([readyRace, minDurationPromise]).then(() => {
      if (cancelled || completedRef.current) return;
      barFinishing = true;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }

      const startValue = displayedScale;
      const finishStart = performance.now();
      const finishBar = () => {
        if (cancelled || completedRef.current) return;
        const t = Math.min(1, (performance.now() - finishStart) / 90);
        setScale(startValue + (1 - startValue) * t);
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
  }, [logoSrc, preloadAssets, onPreloaderStart]);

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
