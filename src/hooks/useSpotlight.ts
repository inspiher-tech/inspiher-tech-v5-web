"use client";

import { useEffect } from "react";
import { FINE_POINTER_QUERY, REDUCED_MOTION_QUERY } from "./useMediaQuery";

export function useSpotlight(): void {
  useEffect(() => {
    if (
      window.matchMedia(REDUCED_MOTION_QUERY).matches ||
      !window.matchMedia(FINE_POINTER_QUERY).matches
    ) {
      return;
    }

    const cards = Array.from(document.querySelectorAll<HTMLElement>(".spot"));
    if (cards.length === 0) {
      return;
    }

    let rafId = 0;
    let pendingCard: HTMLElement | null = null;
    let pendingX = 0;
    let pendingY = 0;

    const flush = () => {
      rafId = 0;
      if (!pendingCard) return;
      const rect = pendingCard.getBoundingClientRect();
      pendingCard.style.setProperty("--mx", `${pendingX - rect.left}px`);
      pendingCard.style.setProperty("--my", `${pendingY - rect.top}px`);
    };

    const cleanups = cards.map((card) => {
      const onPointerMove = (event: PointerEvent) => {
        pendingCard = card;
        pendingX = event.clientX;
        pendingY = event.clientY;
        if (!rafId) {
          rafId = window.requestAnimationFrame(flush);
        }
      };
      card.addEventListener("pointermove", onPointerMove, { passive: true });
      return () => card.removeEventListener("pointermove", onPointerMove);
    });

    return () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
      cleanups.forEach((cleanup) => cleanup());
    };
  }, []);
}
