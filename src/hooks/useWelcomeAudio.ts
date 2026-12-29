"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { SpeechData } from "@/types/site";

export interface CaptionChunk {
  readonly start: number;
  readonly end: number;
  readonly words: readonly string[];
  readonly wordStarts: readonly number[];
  readonly wordEnds: readonly number[];
  readonly wordMarks: readonly number[];
}

const clamp = (value: number, min = 0, max = 1): number =>
  Math.max(min, Math.min(max, value));

function buildCaptionChunks(speech: SpeechData): {
  chunks: readonly CaptionChunk[];
  fallbackTotalDuration: number;
} {
  const chunks: CaptionChunk[] = speech.caps.map(([start, rawEnd, text]) => {
    const words = text.trim().split(/\s+/).filter(Boolean);
    const duration =
      Number.isFinite(rawEnd - start) && rawEnd - start > 0.25
        ? rawEnd - start
        : Math.max(1.5, words.length * 0.32);
    const end = start + duration;

    const weights = words.map((word) => Math.max(1, word.length) + 1.2);
    const totalWeight = weights.reduce((sum, w) => sum + w, 0) || 1;

    let elapsedWeight = 0;
    const wordStarts: number[] = [];
    const wordEnds: number[] = [];

    words.forEach((_word, idx) => {
      const wStart = start + (duration * elapsedWeight) / totalWeight;
      elapsedWeight += weights[idx] ?? 1;
      const wEnd = start + (duration * elapsedWeight) / totalWeight;
      wordStarts.push(wStart);
      wordEnds.push(wEnd);
    });

    return {
      start,
      end,
      words,
      wordStarts,
      wordEnds,
      wordMarks: wordStarts,
    };
  });

  const lastEnd = chunks[chunks.length - 1]?.end ?? 1;
  return {
    chunks,
    fallbackTotalDuration: Number.isFinite(lastEnd) && lastEnd > 0 ? lastEnd : 1,
  };
}

export interface WelcomeAudioControls {
  readonly isSpeaking: boolean;
  readonly isDocked: boolean;
  readonly activeCueIndex: number;
  readonly activeChunk: CaptionChunk | null;
  readonly activeWordIndex: number;
  readonly activeWordProgress: number;
  readonly cueProgress: number;
  readonly progressRatio: number;
  readonly errorMessage: string | null;
  readonly toggleSpeak: () => void;
  readonly stopSpeak: () => void;
  readonly sampleMouth: () => readonly [number, number];
  readonly isAudioPlaying: () => boolean;
  readonly getVoiceCueState: () => { readonly cueIndex: number; readonly cueProgress: number };
}

export function useWelcomeAudio(
  speech: SpeechData,
  getAudioElement: () => HTMLAudioElement | null
): WelcomeAudioControls {
  const lastCommittedRef = useRef<{
    cueIdx: number;
    wordIdx: number;
    wordProg: number;
    cueProg: number;
    progress: number;
  }>({
    cueIdx: -1,
    wordIdx: -1,
    wordProg: -1,
    cueProg: -1,
    progress: -1,
  });

  const mouthOutRef = useRef<[number, number]>([0, 0]);
  const voiceCueStateRef = useRef<{ cueIndex: number; cueProgress: number }>({
    cueIndex: 0,
    cueProgress: 0,
  });
  const rafRef = useRef<number>(0);

  const { chunks, fallbackTotalDuration } = useMemo(
    () => buildCaptionChunks(speech),
    [speech]
  );

  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isDocked, setIsDocked] = useState(false);
  const [activeCueIndex, setActiveCueIndex] = useState(0);
  const [activeWordIndex, setActiveWordIndex] = useState(0);
  const [activeWordProgress, setActiveWordProgress] = useState(0);
  const [cueProgress, setCueProgress] = useState(0);
  const [progressRatio, setProgressRatio] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const syncDock = useCallback((speakingNow: boolean) => {
    if (!speakingNow) {
      setIsDocked(false);
      return;
    }
    const consoleEl = document.querySelector<HTMLElement>("[data-hero-console]");
    const consoleVisible =
      consoleEl !== null && window.getComputedStyle(consoleEl).display !== "none";
    const docked =
      consoleVisible && window.scrollY < window.innerHeight * 0.4;
    setIsDocked(docked);
  }, []);

  const stopSpeak = useCallback(() => {
    const audio = getAudioElement();
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    setIsSpeaking(false);
    setIsDocked(false);
    lastCommittedRef.current = {
      cueIdx: -1,
      wordIdx: -1,
      wordProg: -1,
      cueProg: -1,
      progress: -1,
    };
    voiceCueStateRef.current.cueIndex = 0;
    voiceCueStateRef.current.cueProgress = 0;
    setActiveCueIndex(0);
    setActiveWordIndex(0);
    setActiveWordProgress(0);
    setCueProgress(0);
    setProgressRatio(0);
    setErrorMessage(null);
    document.documentElement.classList.remove("speaking");
  }, [getAudioElement]);

  const toggleSpeak = useCallback(() => {
    const audio = getAudioElement();
    if (!audio) {
      return;
    }
    if (!audio.paused) {
      stopSpeak();
      return;
    }

    setErrorMessage(null);
    lastCommittedRef.current = {
      cueIdx: -1,
      wordIdx: -1,
      wordProg: -1,
      cueProg: -1,
      progress: -1,
    };
    voiceCueStateRef.current.cueIndex = 0;
    voiceCueStateRef.current.cueProgress = 0;
    setActiveCueIndex(0);
    setActiveWordIndex(0);
    setActiveWordProgress(0);
    setCueProgress(0);
    setIsSpeaking(true);
    document.documentElement.classList.add("speaking");
    syncDock(true);

    audio.play().catch(() => {
      setIsSpeaking(false);
      setIsDocked(false);
      document.documentElement.classList.remove("speaking");
      setErrorMessage("Audio could not start on this device.");
    });
  }, [getAudioElement, stopSpeak, syncDock]);

  useEffect(() => {
    const audio = getAudioElement();
    if (!audio) {
      return;
    }

    const computeAndCommit = () => {
      const t = audio.currentTime;
      let cueIdx = 0;
      for (let i = 0; i < chunks.length; i += 1) {
        const c = chunks[i];
        if (c && t >= c.start) {
          cueIdx = i;
        }
      }

      const chunk = chunks[cueIdx];
      let wordIdx = 0;
      let wordProg = 0;
      let localCueProg = 0;

      if (chunk && chunk.words.length > 0) {
        const cueDuration = Math.max(0.25, chunk.end - chunk.start);
        localCueProg = clamp((t - chunk.start) / cueDuration, 0, 1);

        for (let i = 0; i < chunk.wordStarts.length; i += 1) {
          const ws = chunk.wordStarts[i] ?? chunk.start;
          if (t >= ws) {
            wordIdx = i;
          }
        }

        const wStart = chunk.wordStarts[wordIdx] ?? chunk.start;
        const wEnd = chunk.wordEnds[wordIdx] ?? chunk.end;
        const wDur = Math.max(0.05, wEnd - wStart);
        wordProg = clamp((t - wStart) / wDur, 0, 1);
      }

      const totalDuration =
        Number.isFinite(audio.duration) && audio.duration > 0
          ? audio.duration
          : fallbackTotalDuration;

      voiceCueStateRef.current.cueIndex = cueIdx;
      voiceCueStateRef.current.cueProgress = localCueProg;

      const qWordProg = Math.round(wordProg * 5) / 5;
      const qCueProg = Math.round(localCueProg * 50) / 50;
      const qProgress = Math.round(clamp(t / totalDuration, 0, 1) * 100) / 100;
      const last = lastCommittedRef.current;

      if (cueIdx !== last.cueIdx) {
        last.cueIdx = cueIdx;
        setActiveCueIndex(cueIdx);
      }
      if (wordIdx !== last.wordIdx) {
        last.wordIdx = wordIdx;
        setActiveWordIndex(wordIdx);
      }
      if (qWordProg !== last.wordProg) {
        last.wordProg = qWordProg;
        setActiveWordProgress(qWordProg);
      }
      if (qCueProg !== last.cueProg) {
        last.cueProg = qCueProg;
        setCueProgress(qCueProg);
      }
      if (qProgress !== last.progress) {
        last.progress = qProgress;
        setProgressRatio(qProgress);
      }
    };

    const updateSubtitleFrame = () => {
      computeAndCommit();
      if (!audio.paused) {
        rafRef.current = window.requestAnimationFrame(updateSubtitleFrame);
      }
    };

    const onEnded = () => stopSpeak();
    const onPlaying = () => {
      computeAndCommit();
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current);
      }
      rafRef.current = window.requestAnimationFrame(updateSubtitleFrame);
    };
    const onTimeUpdate = () => {
      computeAndCommit();
    };

    audio.addEventListener("ended", onEnded);
    audio.addEventListener("playing", onPlaying);
    audio.addEventListener("timeupdate", onTimeUpdate);

    return () => {
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("playing", onPlaying);
      audio.removeEventListener("timeupdate", onTimeUpdate);
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, [chunks, fallbackTotalDuration, getAudioElement, stopSpeak]);

  useEffect(() => {
    if (!isSpeaking) {
      return;
    }

    let scrollRafId = 0;
    const onScrollOrResize = () => {
      if (scrollRafId) return;
      scrollRafId = window.requestAnimationFrame(() => {
        scrollRafId = 0;
        syncDock(true);
      });
    };
    const onKeyDown = (event: KeyboardEvent) => {
      const audio = getAudioElement();
      if (event.key === "Escape" && audio && !audio.paused) {
        stopSpeak();
      }
    };
    const onVisibilityChange = () => {
      const audio = getAudioElement();
      if (document.hidden && audio && !audio.paused) {
        stopSpeak();
      }
    };
    const onPageHide = () => {
      const audio = getAudioElement();
      if (audio && !audio.paused) {
        stopSpeak();
      }
    };

    window.addEventListener("scroll", onScrollOrResize, { passive: true });
    window.addEventListener("resize", onScrollOrResize, { passive: true });
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("pagehide", onPageHide, { passive: true });
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      if (scrollRafId) {
        window.cancelAnimationFrame(scrollRafId);
      }
      window.removeEventListener("scroll", onScrollOrResize);
      window.removeEventListener("resize", onScrollOrResize);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pagehide", onPageHide);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [getAudioElement, isSpeaking, stopSpeak, syncDock]);

  const sampleMouth = useCallback((): readonly [number, number] => {
    const out = mouthOutRef.current;
    const audio = getAudioElement();
    if (!audio || audio.paused || audio.ended) {
      out[0] = 0;
      out[1] = 0;
      return out;
    }
    const frameFloat = audio.currentTime * speech.fps;
    const idx = Math.floor(frameFloat);
    const frac = frameFloat - idx;
    const aO = speech.o[idx] ?? 0;
    const bO = speech.o[idx + 1] ?? 0;
    const aW = speech.w[idx] ?? 0;
    const bW = speech.w[idx + 1] ?? 0;
    out[0] = (aO + (bO - aO) * frac) / 99;
    out[1] = (aW + (bW - aW) * frac) / 99;
    return out;
  }, [getAudioElement, speech]);

  const isAudioPlaying = useCallback((): boolean => {
    const audio = getAudioElement();
    return Boolean(audio && !audio.paused && !audio.ended);
  }, [getAudioElement]);

  const getVoiceCueState = useCallback(
    () => voiceCueStateRef.current,
    []
  );

  return {
    isSpeaking,
    isDocked,
    activeCueIndex,
    activeChunk: chunks[activeCueIndex] ?? null,
    activeWordIndex,
    activeWordProgress,
    cueProgress,
    progressRatio,
    errorMessage,
    toggleSpeak,
    stopSpeak,
    sampleMouth,
    isAudioPlaying,
    getVoiceCueState,
  };
}
