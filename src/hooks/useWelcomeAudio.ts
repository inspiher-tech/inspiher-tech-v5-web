"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { SpeechData } from "@/types/site";

interface CaptionChunk {
  readonly start: number;
  readonly end: number;
  readonly words: readonly string[];
  readonly wordMarks: readonly number[];
}

function buildCaptionChunks(speech: SpeechData): readonly CaptionChunk[] {
  const splitParts = speech.caps.flatMap(([start, end, text]) => {
    const parts: string[] = [];
    const allWords = text.split(/\s+/);
    const numChunks = Math.ceil(text.length / 52);
    const targetSize = text.length / numChunks;
    let current: string[] = [];
    let len = 0;
    let done = 0;

    for (const word of allWords) {
      if (
        current.length > 0 &&
        parts.length < numChunks - 1 &&
        len + word.length / 2 > targetSize
      ) {
        parts.push(current.join(" "));
        current = [];
        len = 0;
      }
      current.push(word);
      len += word.length + 1;
    }
    parts.push(current.join(" "));

    return parts.map((part) => {
      const from = start + ((end - start) * done) / (text.length + 1);
      done += part.length + 1;
      const to = start + ((end - start) * done) / (text.length + 1);
      return [from, to, part] as const;
    });
  });

  return splitParts.map(([start, end, text]) => {
    const words = text.split(/\s+/);
    const total = text.length;
    let consumed = 0;
    const wordMarks = words.map((word) => {
      const mark = start + ((end - start) * consumed) / total;
      consumed += word.length + 1;
      return mark;
    });
    return { start, end, words, wordMarks };
  });
}

export interface WelcomeAudioControls {
  readonly isSpeaking: boolean;
  readonly isDocked: boolean;
  readonly activeChunk: CaptionChunk | null;
  readonly activeWordIndex: number;
  readonly progressRatio: number;
  readonly errorMessage: string | null;
  readonly toggleSpeak: () => void;
  readonly stopSpeak: () => void;
  readonly sampleMouth: () => readonly [number, number];
  readonly isAudioPlaying: () => boolean;
}

export function useWelcomeAudio(
  speech: SpeechData,
  getAudioElement: () => HTMLAudioElement | null
): WelcomeAudioControls {
  const rafRef = useRef<number>(0);

  const chunks = useMemo(() => buildCaptionChunks(speech), [speech]);

  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isDocked, setIsDocked] = useState(false);
  const [activeLineIndex, setActiveLineIndex] = useState(0);
  const [activeWordIndex, setActiveWordIndex] = useState(0);
  const [progressRatio, setProgressRatio] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const syncDock = useCallback((speakingNow: boolean) => {
    const consoleEl = document.querySelector<HTMLElement>("[data-hero-console]");
    const consoleVisible =
      consoleEl !== null && window.getComputedStyle(consoleEl).display !== "none";
    const docked =
      speakingNow && consoleVisible && window.scrollY < window.innerHeight * 0.4;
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
    setActiveLineIndex(0);
    setActiveWordIndex(0);
    setIsSpeaking(true);
    document.documentElement.classList.add("speaking");
    syncDock(true);

    audio.play().catch(() => {
      setErrorMessage("Audio could not start on this device.");
    });
  }, [getAudioElement, stopSpeak, syncDock]);

  useEffect(() => {
    const audio = getAudioElement();
    if (!audio) {
      return;
    }

    const updateSubtitleFrame = () => {
      const t = audio.currentTime;
      let lineIdx = 0;
      chunks.forEach((chunk, index) => {
        if (t >= chunk.start) {
          lineIdx = index;
        }
      });

      const chunk = chunks[lineIdx];
      let wordIdx = 0;
      if (chunk) {
        chunk.wordMarks.forEach((mark, index) => {
          if (t >= mark) {
            wordIdx = index;
          }
        });
      }

      setActiveLineIndex(lineIdx);
      setActiveWordIndex(wordIdx);
      setProgressRatio(audio.duration ? t / audio.duration : 0);

      if (!audio.paused) {
        rafRef.current = window.requestAnimationFrame(updateSubtitleFrame);
      }
    };

    const onEnded = () => stopSpeak();
    const onPlaying = () => {
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current);
      }
      rafRef.current = window.requestAnimationFrame(updateSubtitleFrame);
    };

    audio.addEventListener("ended", onEnded);
    audio.addEventListener("playing", onPlaying);

    return () => {
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("playing", onPlaying);
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, [chunks, getAudioElement, stopSpeak]);

  useEffect(() => {
    const onScrollOrResize = () => syncDock(isSpeaking);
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

    window.addEventListener("scroll", onScrollOrResize, { passive: true });
    window.addEventListener("resize", onScrollOrResize, { passive: true });
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      window.removeEventListener("scroll", onScrollOrResize);
      window.removeEventListener("resize", onScrollOrResize);
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [getAudioElement, isSpeaking, stopSpeak, syncDock]);

  const sampleMouth = useCallback((): readonly [number, number] => {
    const audio = getAudioElement();
    if (!audio || audio.paused) {
      return [0, 0] as const;
    }
    const frameFloat = audio.currentTime * speech.fps;
    const idx = Math.floor(frameFloat);
    const frac = frameFloat - idx;
    const sample = (arr: readonly number[]): number => {
      const a = arr[idx] ?? 0;
      const b = arr[idx + 1] ?? 0;
      return (a + (b - a) * frac) / 99;
    };
    return [sample(speech.o), sample(speech.w)] as const;
  }, [getAudioElement, speech]);

  const isAudioPlaying = useCallback((): boolean => {
    const audio = getAudioElement();
    return Boolean(audio && !audio.paused);
  }, [getAudioElement]);

  return {
    isSpeaking,
    isDocked,
    activeChunk: chunks[activeLineIndex] ?? null,
    activeWordIndex,
    progressRatio,
    errorMessage,
    toggleSpeak,
    stopSpeak,
    sampleMouth,
    isAudioPlaying,
  };
}
