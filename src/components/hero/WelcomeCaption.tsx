"use client";

import { useCallback, useEffect, useRef } from "react";
import { CloseIcon } from "@/components/layout/Icons";
import { useSiteExperience } from "@/components/layout/SiteExperienceProvider";
import styles from "./WelcomeCaption.module.css";

interface WelcomeCaptionProps {
  docked?: boolean;
}

interface WordMetric {
  readonly left: number;
  readonly width: number;
}

interface CachedGeometry {
  viewportWidth: number;
  trackWidth: number;
  words: WordMetric[];
}

const REDUCED_WINDOW_SIZE = 5;

export function WelcomeCaption({ docked = false }: WelcomeCaptionProps) {
  const { isReducedMotion, welcomeAudio } = useSiteExperience();
  const {
    isSpeaking,
    isDocked,
    activeCueIndex,
    activeChunk,
    activeWordIndex,
    activeWordProgress,
    progressRatio,
    errorMessage,
    stopSpeak,
  } = welcomeAudio;

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLSpanElement | null>(null);
  const geometryRef = useRef<CachedGeometry>({
    viewportWidth: 0,
    trackWidth: 0,
    words: [],
  });

  const applyTrackOffset = useCallback(
    (wordIdx: number, wordProg: number) => {
      const track = trackRef.current;
      if (!track) return;

      if (isReducedMotion || errorMessage) {
        track.style.transform = "none";
        return;
      }

      const geo = geometryRef.current;
      if (geo.viewportWidth <= 0 || geo.trackWidth <= 0) {
        track.style.transform = "translate3d(0px, 0, 0)";
        return;
      }

      if (geo.trackWidth <= geo.viewportWidth * 0.86) {
        const centered = (geo.viewportWidth - geo.trackWidth) / 2;
        track.style.transform = `translate3d(${centered.toFixed(1)}px, 0, 0)`;
        return;
      }

      const metric = geo.words[wordIdx];
      const edgePad = Math.round(geo.viewportWidth * 0.12);
      const minX = geo.viewportWidth - geo.trackWidth - edgePad;
      const maxX = edgePad;
      const focusX = metric
        ? metric.left + metric.width * wordProg
        : geo.trackWidth * 0.5;
      const targetX = geo.viewportWidth * 0.42 - focusX;
      const clampedX = Math.max(minX, Math.min(maxX, targetX));

      track.style.transform = `translate3d(${clampedX.toFixed(1)}px, 0, 0)`;
    },
    [errorMessage, isReducedMotion]
  );

  const measureGeometry = useCallback(() => {
    const viewport = viewportRef.current;
    const track = trackRef.current;
    if (!viewport || !track) return;

    const wordEls = track.querySelectorAll<HTMLElement>("[data-caption-word]");
    const words: WordMetric[] = Array.from(wordEls, (el) => ({
      left: el.offsetLeft,
      width: el.offsetWidth,
    }));

    geometryRef.current = {
      viewportWidth: viewport.clientWidth,
      trackWidth: track.scrollWidth,
      words,
    };

    applyTrackOffset(activeWordIndex, activeWordProgress);
  }, [activeWordIndex, activeWordProgress, applyTrackOffset]);

  const shouldRender = docked === isDocked;

  // Measure geometry only when cue changes, speaking toggles, or viewport resizes
  useEffect(() => {
    if (!shouldRender || !isSpeaking || isReducedMotion || errorMessage) {
      if (trackRef.current && (isReducedMotion || errorMessage)) {
        trackRef.current.style.transform = "none";
      }
      return;
    }

    const viewport = viewportRef.current;
    if (!viewport) return;

    const rafId = window.requestAnimationFrame(measureGeometry);
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(measureGeometry);
      ro.observe(viewport);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      ro?.disconnect();
    };
  }, [
    shouldRender,
    isSpeaking,
    isReducedMotion,
    errorMessage,
    activeCueIndex,
    docked,
    measureGeometry,
  ]);

  // Update GPU translate3d strictly from cached metrics during word playback
  useEffect(() => {
    if (!shouldRender || !isSpeaking) return;
    applyTrackOffset(activeWordIndex, activeWordProgress);
  }, [
    shouldRender,
    isSpeaking,
    activeWordIndex,
    activeWordProgress,
    applyTrackOffset,
  ]);

  // Render only in the matching slot (docked inside console vs fixed floating)
  if (!shouldRender) {
    return null;
  }

  const words = activeChunk?.words ?? [];
  let displayStart = 0;
  let displayWords = words;

  if (isReducedMotion && words.length > REDUCED_WINDOW_SIZE) {
    displayStart =
      Math.floor(activeWordIndex / REDUCED_WINDOW_SIZE) * REDUCED_WINDOW_SIZE;
    displayWords = words.slice(displayStart, displayStart + REDUCED_WINDOW_SIZE);
  }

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
        className={`${styles.viewport} ${isReducedMotion ? styles.reducedViewport : ""}`}
        data-caption-viewport
      >
        <span
          ref={trackRef}
          className={`${styles.track} ${isReducedMotion ? styles.reducedTrack : ""}`}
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
