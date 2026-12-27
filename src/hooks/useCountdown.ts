"use client";

import { useEffect, useState } from "react";

export interface CountdownParts {
  readonly days: string;
  readonly hours: string;
  readonly minutes: string;
  readonly seconds: string;
  readonly isExpired: boolean;
  readonly inlineLabel: string;
}

function computeCountdown(targetTimestamp: number): CountdownParts {
  const remainingSeconds = Math.max(
    0,
    Math.floor((targetTimestamp - Date.now()) / 1000)
  );
  const daysNum = Math.floor(remainingSeconds / 86400);
  const hoursNum = Math.floor(remainingSeconds / 3600) % 24;
  const minutesNum = Math.floor(remainingSeconds / 60) % 60;
  const secondsNum = remainingSeconds % 60;

  const days = String(daysNum).padStart(2, "0");
  const hours = String(hoursNum).padStart(2, "0");
  const minutes = String(minutesNum).padStart(2, "0");
  const seconds = String(secondsNum).padStart(2, "0");
  const isExpired = remainingSeconds === 0;

  return {
    days,
    hours,
    minutes,
    seconds,
    isExpired,
    inlineLabel: isExpired
      ? "STARTED"
      : `STARTS IN ${days}d ${hours}h ${minutes}m ${seconds}s`,
  };
}

export function useCountdown(
  targetIso: string,
  active = true
): CountdownParts | null {
  const [parts, setParts] = useState<CountdownParts | null>(null);

  useEffect(() => {
    const targetTimestamp = Date.parse(targetIso);
    if (Number.isNaN(targetTimestamp)) {
      return;
    }

    let intervalId: number | null = null;
    const update = () => setParts(computeCountdown(targetTimestamp));

    const stopTimer = () => {
      if (intervalId !== null) {
        window.clearInterval(intervalId);
        intervalId = null;
      }
    };

    const startTimer = () => {
      stopTimer();
      if (!active || document.hidden) return;
      update();
      intervalId = window.setInterval(() => {
        if (document.hidden) return;
        update();
      }, 1000);
    };

    update();
    startTimer();

    const onVisibilityChange = () => {
      if (document.hidden) {
        stopTimer();
      } else {
        startTimer();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      stopTimer();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [targetIso, active]);

  return parts;
}
