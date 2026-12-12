"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { useSiteExperience } from "@/components/layout/SiteExperienceProvider";
import { REDUCED_MOTION_QUERY } from "@/hooks/useMediaQuery";
import styles from "./Preloader.module.css";

interface PreloaderProps {
  logoSrc: string;
}

export function Preloader({ logoSrc }: PreloaderProps) {
  const { onPreloaderStart } = useSiteExperience();
  const [removed, setRemoved] = useState(false);
  const [percent, setPercent] = useState(0);
  const [scale, setScale] = useState(0);
  const preRef = useRef<HTMLDivElement | null>(null);
  const completedRef = useRef(false);

  useEffect(() => {
    if (completedRef.current) return;

    const reducedMotion = window.matchMedia(REDUCED_MOTION_QUERY).matches;
    const preEl = preRef.current;
    let cancelled = false;
    let timerId: number | null = null;

    const leavePre = () => {
      if (cancelled || completedRef.current || !preEl || preEl.dataset.out) return;
      completedRef.current = true;
      preEl.dataset.out = "1";

      if (reducedMotion) {
        setRemoved(true);
        onPreloaderStart();
        return;
      }

      gsap
        .timeline()
        .to(preEl, {
          yPercent: -100,
          duration: 0.85,
          ease: "expo.inOut",
          onComplete: () => setRemoved(true),
        })
        .add(onPreloaderStart, 0.35);
    };

    if (reducedMotion) {
      leavePre();
      return;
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
        window.setTimeout(resolve, 2500);
      }),
    ]).then(() => {
      ready = true;
    });

    const step = () => {
      if (cancelled) return;
      const elapsedRatio = Math.min(1, (performance.now() - startTime) / 1100);
      const progress = ready ? elapsedRatio : Math.min(elapsedRatio, 0.9);
      setPercent(Math.round(progress * 100));
      setScale(progress);
      if (progress >= 1) {
        leavePre();
      } else {
        timerId = window.setTimeout(step, 33);
      }
    };

    step();

    return () => {
      cancelled = true;
      if (timerId !== null) {
        window.clearTimeout(timerId);
      }
    };
  }, [onPreloaderStart]);

  if (removed) {
    return null;
  }

  return (
    <div ref={preRef} className={styles.pre} aria-hidden="true" data-preloader>
      <img src={logoSrc} alt="" />
      <b>{percent}</b>
      <i>
        <span style={{ transform: `scaleX(${scale})` }} />
      </i>
    </div>
  );
}

