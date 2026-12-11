"use client";

import { useEffect, useState } from "react";
import { PORTRAIT_PHONE_QUERY } from "./useMediaQuery";

export interface ScrollProgressState {
  readonly isNavSolid: boolean;
  readonly isNavAway: boolean;
  readonly showTabBar: boolean;
  readonly progressRatio: number;
  readonly activeSectionId: string;
}

export function useScrollProgress(isMenuOpen: boolean): ScrollProgressState {
  const [state, setState] = useState<Omit<ScrollProgressState, "isNavSolid"> & { scrolledPast20: boolean }>({
    scrolledPast20: false,
    isNavAway: false,
    showTabBar: false,
    progressRatio: 0,
    activeSectionId: "home",
  });

  useEffect(() => {
    const portraitQuery = window.matchMedia(PORTRAIT_PHONE_QUERY);
    let lastY = window.scrollY;

    const updateScroll = () => {
      const y = window.scrollY;
      const scrolledPast20 = y > 20;

      if (!portraitQuery.matches) {
        lastY = y;
        setState((prev) => ({
          ...prev,
          scrolledPast20,
          isNavAway: false,
          showTabBar: false,
          progressRatio: 0,
        }));
        return;
      }

      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      const progressRatio = maxScroll > 0 ? Math.max(0, Math.min(1, y / maxScroll)) : 0;
      const showTabBar = y > window.innerHeight * 0.7 && !isMenuOpen;

      setState((prev) => {
        let nextAway = prev.isNavAway;
        if (Math.abs(y - lastY) > 6) {
          nextAway = y > lastY && y > window.innerHeight && !isMenuOpen;
          lastY = y;
        }
        return {
          ...prev,
          scrolledPast20,
          isNavAway: nextAway,
          showTabBar,
          progressRatio,
        };
      });
    };

    updateScroll();
    window.addEventListener("scroll", updateScroll, { passive: true });
    portraitQuery.addEventListener("change", updateScroll);

    return () => {
      window.removeEventListener("scroll", updateScroll);
      portraitQuery.removeEventListener("change", updateScroll);
    };
  }, [isMenuOpen]);

  useEffect(() => {
    const sections = Array.from(
      document.querySelectorAll<HTMLElement>("main > section[id]")
    );
    if (sections.length === 0) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.target.id) {
            setState((prev) =>
              prev.activeSectionId === entry.target.id
                ? prev
                : { ...prev, activeSectionId: entry.target.id }
            );
          }
        }
      },
      { rootMargin: "-45% 0px -50% 0px" }
    );

    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);

  return {
    isNavSolid: isMenuOpen || state.scrolledPast20,
    isNavAway: state.isNavAway,
    showTabBar: state.showTabBar,
    progressRatio: state.progressRatio,
    activeSectionId: state.activeSectionId,
  };
}

