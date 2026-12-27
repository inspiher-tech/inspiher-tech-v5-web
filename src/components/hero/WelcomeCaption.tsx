"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CloseIcon } from "@/components/layout/Icons";
import { useSiteExperience } from "@/components/layout/SiteExperienceProvider";
import styles from "./WelcomeCaption.module.css";

interface WelcomeCaptionProps {
  docked?: boolean;
}

type WordWindow = readonly [start: number, end: number];

const FALLBACK_WINDOW_SIZE = 4;

export function WelcomeCaption({ docked = false }: WelcomeCaptionProps) {
  const { isReducedMotion, welcomeAudio } = useSiteExperience();
  const {
    isSpeaking,
    isDocked,
    activeCueIndex,
    activeChunk,
    activeWordIndex,
    progressRatio,
    errorMessage,
    stopSpeak,
  } = welcomeAudio;

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const measureRef = useRef<HTMLSpanElement | null>(null);
  const [windowsState, setWindowsState] = useState<{
    cueIndex: number;
    windows: readonly WordWindow[];
  }>({ cueIndex: -1, windows: [] });

  const shouldRender = docked === isDocked;
  const words = activeChunk?.words ?? [];

  const computeWindows = useCallback(() => {
    const viewport = viewportRef.current;
    const measureEl = measureRef.current;
    if (!viewport || !measureEl) return;

    const wordEls = measureEl.querySelectorAll<HTMLElement>(
      "[data-caption-measure-word]"
    );
    if (wordEls.length === 0) return;

    const usableWidth = Math.max(100, viewport.clientWidth - 12);
    const computedStyle = window.getComputedStyle(measureEl);
    const gapPx = Number.parseFloat(computedStyle.columnGap || computedStyle.gap || "6") || 6;

    const built: WordWindow[] = [];
    let start = 0;
    let lineWidth = 0;

    for (let i = 0; i < wordEls.length; i += 1) {
      const w = wordEls[i]?.getBoundingClientRect().width ?? 0;
      const nextWidth = i === start ? w : lineWidth + gapPx + w;
      if (i > start && nextWidth > usableWidth) {
        built.push([start, i]);
        start = i;
        lineWidth = w;
      } else {
        lineWidth = nextWidth;
      }
    }
    if (start < wordEls.length) {
      built.push([start, wordEls.length]);
    }

    setWindowsState({ cueIndex: activeCueIndex, windows: built });
  }, [activeCueIndex]);

  // Measure word widths strictly on cue change, speaking toggle, or viewport resize
  useEffect(() => {
    if (!shouldRender || !isSpeaking || errorMessage) {
      return;
    }

    const viewport = viewportRef.current;
    if (!viewport) return;

    const rafId = window.requestAnimationFrame(computeWindows);
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(computeWindows);
      ro.observe(viewport);
    }
    let cancelled = false;
    document.fonts?.ready.then(() => {
      if (!cancelled) {
        computeWindows();
      }
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      ro?.disconnect();
    };
  }, [shouldRender, isSpeaking, errorMessage, activeCueIndex, docked, computeWindows]);

  // Render only in the matching slot (docked inside console vs fixed floating)
  if (!shouldRender) {
    return null;
  }

  let displayStart = 0;
  let displayEnd = Math.min(words.length, FALLBACK_WINDOW_SIZE);

  if (windowsState.cueIndex === activeCueIndex && windowsState.windows.length > 0) {
    const matched =
      windowsState.windows.find(
        ([s, e]) => activeWordIndex >= s && activeWordIndex < e
      ) ?? windowsState.windows[windowsState.windows.length - 1];
    if (matched) {
      displayStart = matched[0];
      displayEnd = matched[1];
    }
  } else if (words.length > FALLBACK_WINDOW_SIZE) {
    displayStart =
      Math.floor(activeWordIndex / FALLBACK_WINDOW_SIZE) * FALLBACK_WINDOW_SIZE;
    displayEnd = Math.min(words.length, displayStart + FALLBACK_WINDOW_SIZE);
  } else {
    displayEnd = words.length;
  }

  const displayWords = words.slice(displayStart, displayEnd);

  return (
    <div
      className={`${styles.caption} ${docked ? styles.docked : ""}`}
      hidden={!isSpeaking}
      data-caption-bar
    >
      <span className="eq" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      <div
        ref={viewportRef}
        className={`${styles.viewport} ${styles.centeredViewport} ${isReducedMotion ? styles.reducedViewport : ""}`}
        data-caption-viewport
      >
        <span
          ref={measureRef}
          className={styles.measureTrack}
          aria-hidden="true"
        >
          {words.map((word, idx) => (
            <span
              key={`m-${activeCueIndex}-${idx}-${word}`}
              data-caption-measure-word
              className={styles.word}
            >
              {word}
            </span>
          ))}
        </span>

        <span
          className={`${styles.track} ${styles.windowTrack} ${isReducedMotion ? styles.reducedTrack : ""}`}
          data-caption-track
        >
          {errorMessage
            ? errorMessage
            : displayWords.map((word, localIdx) => {
                const absIdx = displayStart + localIdx;
                const stateCls =
                  absIdx < activeWordIndex
                    ? styles.past
                    : absIdx === activeWordIndex
                      ? styles.now
                      : styles.upcoming;
                return (
                  <span
                    key={`${activeCueIndex}-${absIdx}-${word}`}
                    data-caption-word
                    className={`${styles.word} ${stateCls}`}
                  >
                    {word}
                  </span>
                );
              })}
        </span>
      </div>
      <button
        type="button"
        aria-label="Stop the welcome"
        onClick={stopSpeak}
      >
        <CloseIcon />
      </button>
      <i
        className={styles.capBar}
        aria-hidden="true"
        style={{ transform: `scaleX(${progressRatio})` }}
      />
    </div>
  );
}
