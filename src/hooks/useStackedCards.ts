"use client";

import { useEffect } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  MOBILE_FLOW_QUERY,
  PORTRAIT_PHONE_QUERY,
  REDUCED_MOTION_QUERY,
} from "./useMediaQuery";

const clamp = (value: number, min = 0, max = 1): number =>
  Math.max(min, Math.min(max, value));

interface CachedCardState {
  readonly card: HTMLElement;
  readonly next: HTMLElement | null;
  readonly groupIndex: number;
  isSticky: boolean;
  stickTop: number;
  height: number;
  targetProgress: number;
  visualProgress: number;
  lastDim: string;
  lastTransform: string;
}

interface CardGroup {
  readonly container: HTMLElement;
  isActive: boolean;
  readonly cards: CachedCardState[];
}

export function useStackedCards(): void {
  useEffect(() => {
    const cardEls = Array.from(document.querySelectorAll<HTMLElement>(".stk"));
    if (cardEls.length === 0) {
      return;
    }

    const mobileFlowQuery = window.matchMedia(MOBILE_FLOW_QUERY);
    const reducedMotion = window.matchMedia(REDUCED_MOTION_QUERY).matches;
    const portraitQuery = window.matchMedia(PORTRAIT_PHONE_QUERY);

    const clearInlineCards = () => {
      for (const card of cardEls) {
        card.style.removeProperty("--dim");
        card.style.removeProperty("--stick");
        card.style.transform = "";
      }
    };

    let cleanupActive: (() => void) | null = null;

    const mountActive = () => {
      if (cleanupActive) return;

      gsap.registerPlugin(ScrollTrigger);

      const groups: CardGroup[] = [];
      const groupMap = new Map<HTMLElement, CardGroup>();
      const states: CachedCardState[] = [];

      for (const card of cardEls) {
        const container = card.parentElement ?? card;
        let group = groupMap.get(container);
        if (!group) {
          group = {
            container,
            isActive: true,
            cards: [],
          };
          groupMap.set(container, group);
          groups.push(group);
        }

        const next = card.nextElementSibling as HTMLElement | null;
        const state: CachedCardState = {
          card,
          next: next && next.classList.contains("stk") ? next : null,
          groupIndex: groups.indexOf(group),
          isSticky: false,
          stickTop: 0,
          height: 1,
          targetProgress: 0,
          visualProgress: 0,
          lastDim: "",
          lastTransform: "",
        };
        states.push(state);
        group.cards.push(state);
      }

      let lastScrollY = -1;
      let dirty = true;
      let settling = false;
      let rafId = 0;

      const writeCardVisual = (
        state: CachedCardState,
        progress: number
      ): void => {
        const nextDim =
          progress <= 0.0001
            ? "0"
            : progress >= 0.9999
              ? "0.5"
              : (progress * 0.5).toFixed(4);
        if (nextDim !== state.lastDim) {
          state.lastDim = nextDim;
          state.card.style.setProperty("--dim", nextDim);
        }

        let nextTransform = "";
        if (!reducedMotion && state.isSticky) {
          if (progress <= 0.0001) {
            nextTransform = "scale3d(1, 1, 1)";
          } else {
            const scale = (1 - progress * 0.06).toFixed(5);
            nextTransform = `scale3d(${scale}, ${scale}, 1)`;
          }
        }

        if (nextTransform !== state.lastTransform) {
          state.lastTransform = nextTransform;
          state.card.style.transform = nextTransform;
        }
      };

      const readTargets = (forceAll: boolean): void => {
        for (const group of groups) {
          if (!forceAll && !group.isActive) continue;

          for (const state of group.cards) {
            let progress = 0;

            if (state.isSticky && state.next) {
              const cardRect = state.card.getBoundingClientRect();
              const nextRect = state.next.getBoundingClientRect();
              const cardCenterX = cardRect.left + cardRect.width * 0.5;
              const nextCenterX = nextRect.left + nextRect.width * 0.5;

              if (
                nextRect.top > cardRect.top - 1 &&
                Math.abs(cardCenterX - nextCenterX) < 8 &&
                cardRect.top <= state.stickTop + 2
              ) {
                const range = Math.max(1, state.height * 0.8);
                progress = clamp(1 - (nextRect.top - cardRect.top - 24) / range);
              }
            }

            state.targetProgress = progress;
          }
        }
      };

      const paint = (
        forceAll = false,
        immediate = false,
        deltaRatio = 1
      ): boolean => {
        if (document.hidden) return false;

        readTargets(forceAll);

        let needsMoreFrames = false;
        const smoothAlpha =
          immediate || reducedMotion
            ? 1
            : 1 - Math.pow(0.62, Math.min(3, Math.max(0.25, deltaRatio)));

        for (const group of groups) {
          if (!forceAll && !group.isActive) continue;

          for (const state of group.cards) {
            const diff = state.targetProgress - state.visualProgress;
            if (smoothAlpha >= 1 || Math.abs(diff) <= 0.0004) {
              state.visualProgress = state.targetProgress;
            } else {
              state.visualProgress += diff * smoothAlpha;
              needsMoreFrames = true;
            }
            writeCardVisual(state, state.visualProgress);
          }
        }

        return needsMoreFrames;
      };

      const measure = () => {
        const portrait = portraitQuery.matches;
        const vh = window.innerHeight;
        const navEl = document.querySelector<HTMLElement>("nav[data-main-nav]");
        const navHeight = navEl ? navEl.offsetHeight : 0;
        const foot = portrait ? 88 : 16;

        for (const state of states) {
          const idx = Number(state.card.style.getPropertyValue("--i")) || 0;
          const gap = portrait ? 12 : 20;
          const top = (portrait ? 10 : navHeight + 14) + idx * gap;
          state.height = Math.max(1, state.card.offsetHeight);
          state.stickTop = Math.round(
            Math.min(top, vh - foot - state.height)
          );
          state.card.style.setProperty("--stick", `${state.stickTop}px`);
          state.isSticky =
            window.getComputedStyle(state.card).position === "sticky";
        }

        dirty = true;
        lastScrollY = -1;
        settling = paint(true, true, 1);
        dirty = false;
        lastScrollY = window.scrollY;
      };

      let observer: IntersectionObserver | null = null;
      if (typeof IntersectionObserver !== "undefined") {
        const containerToGroup = new Map<Element, CardGroup>(
          groups.map((g) => [g.container, g])
        );
        observer = new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              const group = containerToGroup.get(entry.target);
              if (!group) continue;
              const wasActive = group.isActive;
              group.isActive = entry.isIntersecting;
              if (group.isActive && !wasActive) {
                dirty = true;
              } else if (!group.isActive && wasActive) {
                for (const state of group.cards) {
                  state.targetProgress = 0;
                  state.visualProgress = 0;
                  writeCardVisual(state, 0);
                }
              }
            }
          },
          { rootMargin: "200px 0px" }
        );
        for (const group of groups) {
          observer.observe(group.container);
        }
      }

      const onTick = (_time: number, deltaTimeMs: number) => {
        const sy = window.scrollY;
        if (!dirty && !settling && sy === lastScrollY) return;
        const force = dirty;
        dirty = false;
        lastScrollY = sy;
        const deltaRatio = (deltaTimeMs || 16.67) / 16.67;
        settling = paint(force, false, deltaRatio);
      };

      const scheduleFallbackPaint = () => {
        if (!rafId) {
          rafId = window.requestAnimationFrame(() => {
            rafId = 0;
            paint(false, true, 1);
          });
        }
      };

      if (reducedMotion) {
        window.addEventListener("scroll", scheduleFallbackPaint, {
          passive: true,
        });
      } else {
        gsap.ticker.add(onTick);
      }

      ScrollTrigger.addEventListener("refresh", measure);
      window.addEventListener("resize", measure, { passive: true });
      portraitQuery.addEventListener("change", measure);

      let resizeObserver: ResizeObserver | null = null;
      if (typeof ResizeObserver !== "undefined") {
        resizeObserver = new ResizeObserver((entries) => {
          const changed = entries.some((entry) => {
            const el = entry.target as HTMLElement;
            const state = states.find((s) => s.card === el);
            return !state || Math.abs(el.offsetHeight - state.height) > 1;
          });
          if (changed) {
            measure();
          }
        });
        cardEls.forEach((card) => resizeObserver?.observe(card));
      }

      document.fonts?.ready.then(measure);
      measure();

      cleanupActive = () => {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
        }
        if (reducedMotion) {
          window.removeEventListener("scroll", scheduleFallbackPaint);
        } else {
          gsap.ticker.remove(onTick);
        }
        ScrollTrigger.removeEventListener("refresh", measure);
        window.removeEventListener("resize", measure);
        portraitQuery.removeEventListener("change", measure);
        observer?.disconnect();
        resizeObserver?.disconnect();
      };
    };

    const syncMode = () => {
      if (mobileFlowQuery.matches) {
        if (cleanupActive) {
          cleanupActive();
          cleanupActive = null;
        }
        clearInlineCards();
      } else {
        mountActive();
      }
    };

    syncMode();
    mobileFlowQuery.addEventListener("change", syncMode);

    return () => {
      mobileFlowQuery.removeEventListener("change", syncMode);
      if (cleanupActive) {
        cleanupActive();
        cleanupActive = null;
      }
    };
  }, []);
}
