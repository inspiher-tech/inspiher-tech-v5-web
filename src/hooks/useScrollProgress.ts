"use client";

import { useEffect, useState } from "react";
import { PORTRAIT_PHONE_QUERY, TOUCH_OR_MOBILE_QUERY } from "./useMediaQuery";

export interface ScrollProgressState {
  readonly isNavSolid: boolean;
  readonly isNavAway: boolean;
  readonly showTabBar: boolean;
  readonly progressRatio: number;
  readonly activeSectionId: string;
}

interface CachedSectionTop {
  readonly id: string;
  readonly top: number;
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
    const touchOrMobileQuery = window.matchMedia(TOUCH_OR_MOBILE_QUERY);
    let lastWidth = window.innerWidth;
    let rafId = 0;
    let resizeDebounceTimer: number | null = null;
    let sectionTops: CachedSectionTop[] = [];
    let maxScroll = 0;
    let viewportHeight = window.innerHeight;
    let lastProgressCss = "";
    let lastScrolledPast20 = false;
    let activeBandMinY = -Infinity;
    let activeBandMaxY = -Infinity;

    const measureMetrics = () => {
      const sy = window.scrollY;
      viewportHeight = window.innerHeight;
      maxScroll = Math.max(
        0,
        document.documentElement.scrollHeight - viewportHeight
      );
      const ctaStage = document.querySelector<HTMLElement>("[data-cta-stage]");
      const sections = Array.from(
        document.querySelectorAll<HTMLElement>("main section[id]")
      );
      sectionTops = sections.map((section) => {
        const measureEl =
          section.id === "registration" && ctaStage ? ctaStage : section;
        return {
          id: section.id,
          top: measureEl.getBoundingClientRect().top + sy,
        };
      });
      activeBandMinY = -Infinity;
      activeBandMaxY = -Infinity;
    };

    const resolveActiveSection = (scrollY: number): string => {
      if (sectionTops.length === 0) {
        activeBandMinY = -Infinity;
        activeBandMaxY = Infinity;
        return "home";
      }

      const offset = viewportHeight * 0.46;
      const handoffY = scrollY + offset;
      let activeIndex = 0;

      for (let i = 0; i < sectionTops.length; i += 1) {
        if ((sectionTops[i]?.top ?? Infinity) <= handoffY) {
          activeIndex = i;
        }
      }

      activeBandMinY =
        activeIndex > 0
          ? (sectionTops[activeIndex]?.top ?? 0) - offset
          : -Infinity;
      activeBandMaxY =
        activeIndex + 1 < sectionTops.length
          ? (sectionTops[activeIndex + 1]?.top ?? Infinity) - offset
          : Infinity;

      return sectionTops[activeIndex]?.id || "home";
    };

    const updateScroll = () => {
      rafId = 0;
      const y = window.scrollY;
      const scrolledPast20 = y > 20;
      lastScrolledPast20 = scrolledPast20;
      const activeSectionId = resolveActiveSection(y);

      if (!portraitQuery.matches) {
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
    };

    const scheduleUpdate = () => {
      if (!portraitQuery.matches && sectionTops.length > 0) {
        const y = window.scrollY;
        if (
          (y > 20) === lastScrolledPast20 &&
          y >= activeBandMinY &&
          y < activeBandMaxY
        ) {
          return;
        }
      }
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateScroll);
      }
    };

    const scheduleMeasureAndUpdate = () => {
      if (resizeDebounceTimer !== null) {
        window.clearTimeout(resizeDebounceTimer);
      }
      resizeDebounceTimer = window.setTimeout(() => {
        resizeDebounceTimer = null;
        measureMetrics();
        scheduleUpdate();
      }, 180);
    };

    const onResize = () => {
      const nextWidth = window.innerWidth;
      if (
        touchOrMobileQuery.matches &&
        Math.abs(nextWidth - lastWidth) < 2
      ) {
        return;
      }
      lastWidth = nextWidth;
      scheduleMeasureAndUpdate();
    };

    const onOrientationChange = () => {
      lastWidth = window.innerWidth;
      scheduleMeasureAndUpdate();
    };

    const onLoad = () => {
      measureMetrics();
      scheduleUpdate();
    };

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined" && document.body) {
      resizeObserver = new ResizeObserver(scheduleMeasureAndUpdate);
      resizeObserver.observe(document.body);
    }

    measureMetrics();
    updateScroll();
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    window.addEventListener("orientationchange", onOrientationChange, {
      passive: true,
    });
    window.addEventListener("load", onLoad);
    document.fonts?.ready.then(onLoad);
    portraitQuery.addEventListener("change", onLoad);

    return () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
      if (resizeDebounceTimer !== null) {
        window.clearTimeout(resizeDebounceTimer);
      }
      resizeObserver?.disconnect();
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onOrientationChange);
      window.removeEventListener("load", onLoad);
      portraitQuery.removeEventListener("change", onLoad);
    };
  }, []);

  return {
    isNavSolid: isMenuOpen || state.scrolledPast20,
    isNavAway: state.isNavAway,
    showTabBar: state.showTabBar,
    progressRatio: 0,
    activeSectionId: state.activeSectionId,
  };
}
