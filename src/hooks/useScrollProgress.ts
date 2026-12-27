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
  const [state, setState] = useState<{
    readonly scrolledPast20: boolean;
    readonly isNavAway: boolean;
    readonly showTabBar: boolean;
    readonly activeSectionId: string;
  }>({
    scrolledPast20: false,
    isNavAway: false,
    showTabBar: false,
    activeSectionId: "home",
  });

  useEffect(() => {
    const portraitQuery = window.matchMedia(PORTRAIT_PHONE_QUERY);
    let lastY = window.scrollY;
    let rafId = 0;
    let sections: HTMLElement[] = [];
    let ctaStage: HTMLElement | null = null;
    let lastProgressCss = "";

    const cacheElements = () => {
      sections = Array.from(
        document.querySelectorAll<HTMLElement>("main section[id]")
      );
      ctaStage = document.querySelector<HTMLElement>("[data-cta-stage]");
    };

    const resolveActiveSection = (): string => {
      if (sections.length === 0) {
        return "home";
      }

      const handoffY = window.innerHeight * 0.46;
      let activeId = sections[0]?.id || "home";

      for (const section of sections) {
        const measureEl =
          section.id === "registration" && ctaStage ? ctaStage : section;
        const rect = measureEl.getBoundingClientRect();
        if (rect.top <= handoffY) {
          activeId = section.id;
        }
      }

      return activeId;
    };

    const updateScroll = () => {
      rafId = 0;
      const y = window.scrollY;
      const scrolledPast20 = y > 20;
      const activeSectionId = resolveActiveSection();

      if (!portraitQuery.matches) {
        lastY = y;
        if (lastProgressCss !== "0") {
          lastProgressCss = "0";
          document.documentElement.style.setProperty("--scroll-progress", "0");
        }
        setState((prev) => {
          if (
            prev.scrolledPast20 === scrolledPast20 &&
            prev.isNavAway === false &&
            prev.showTabBar === false &&
            prev.activeSectionId === activeSectionId
          ) {
            return prev;
          }
          return {
            scrolledPast20,
            isNavAway: false,
            showTabBar: false,
            activeSectionId,
          };
        });
        return;
      }

      const maxScroll =
        document.documentElement.scrollHeight - window.innerHeight;
      const progressRatio =
        maxScroll > 0 ? Math.max(0, Math.min(1, y / maxScroll)) : 0;
      const progressCss = progressRatio.toFixed(4);
      if (progressCss !== lastProgressCss) {
        lastProgressCss = progressCss;
        document.documentElement.style.setProperty(
          "--scroll-progress",
          progressCss
        );
      }

      const showTabBar = y > window.innerHeight * 0.7 && !isMenuOpen;
      let nextAwayDelta: boolean | null = null;
      if (Math.abs(y - lastY) > 6) {
        nextAwayDelta = y > lastY && y > window.innerHeight && !isMenuOpen;
        lastY = y;
      }

      setState((prev) => {
        const nextAway = nextAwayDelta === null ? prev.isNavAway : nextAwayDelta;
        if (
          prev.scrolledPast20 === scrolledPast20 &&
          prev.isNavAway === nextAway &&
          prev.showTabBar === showTabBar &&
          prev.activeSectionId === activeSectionId
        ) {
          return prev;
        }
        return {
          scrolledPast20,
          isNavAway: nextAway,
          showTabBar,
          activeSectionId,
        };
      });
    };

    const scheduleUpdate = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateScroll);
      }
    };

    const onResize = () => {
      cacheElements();
      scheduleUpdate();
    };

    cacheElements();
    updateScroll();
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    portraitQuery.addEventListener("change", onResize);

    return () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", onResize);
      portraitQuery.removeEventListener("change", onResize);
    };
  }, [isMenuOpen]);

  return {
    isNavSolid: isMenuOpen || state.scrolledPast20,
    isNavAway: state.isNavAway,
    showTabBar: state.showTabBar,
    progressRatio: 0,
    activeSectionId: state.activeSectionId,
  };
}
