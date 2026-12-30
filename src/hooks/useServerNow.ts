"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import {
  getServerClockServerSnapshot,
  getServerClockSnapshot,
  getServerNowMs,
  subscribeServerClock,
  syncServerClock,
  type ServerClockSnapshot,
} from "@/lib/serverClock";

export function useServerClock(): ServerClockSnapshot {
  const snapshot = useSyncExternalStore(
    subscribeServerClock,
    getServerClockSnapshot,
    getServerClockServerSnapshot
  );

  useEffect(() => {
    void syncServerClock(false);
  }, []);

  return snapshot;
}

/**
 * Returns authoritative server time in epoch milliseconds, ticking on clean
 * second boundaries only when `active` and the tab is visible. Returns `null`
 * until the initial server-time sync completes so skewed device clocks never flash.
 */
export function useServerNow(active = true): number | null {
  const clock = useServerClock();
  const [tickNow, setTickNow] = useState<number | null>(null);

  useEffect(() => {
    if (!clock.isReady || !active) {
      return;
    }

    let timerId = 0;
    let initRaf = 0;
    let disposed = false;

    const clearScheduled = () => {
      if (timerId) {
        window.clearTimeout(timerId);
        timerId = 0;
      }
      if (initRaf) {
        window.cancelAnimationFrame(initRaf);
        initRaf = 0;
      }
    };

    const scheduleTick = () => {
      if (disposed || document.hidden) return;
      const current = getServerNowMs();
      setTickNow(current);
      const delay = 1000 - (current % 1000) + 15;
      timerId = window.setTimeout(scheduleTick, delay);
    };

    initRaf = window.requestAnimationFrame(() => {
      initRaf = 0;
      scheduleTick();
    });

    const onVisibilityChange = () => {
      clearScheduled();
      if (!document.hidden && !disposed) {
        scheduleTick();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      disposed = true;
      clearScheduled();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [clock.isReady, clock.syncGeneration, active]);

  if (!clock.isReady) {
    return null;
  }

  return tickNow;
}

