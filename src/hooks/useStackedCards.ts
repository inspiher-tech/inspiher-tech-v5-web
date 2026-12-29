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
  cardDocTop: number;
  centerX: number;
  nextDocTop: number;
  nextStickTop: number;
  sameColumn: boolean;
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
          cardDocTop: 0,
          centerX: 0,
          nextDocTop: 0,
          nextStickTop: 0,
          sameColumn: false,
          targetProgress: 0,
          visualProgress: 0,
          lastDim: "",
          lastTransform: "",
        };
        states.push(state);
        group.cards.push(state);
      }

      const stateByEl = new Map<HTMLElement, CachedCardState>(
        states.map((s) => [s.card, s])
      );

      let rafId = 0;
      let lastTs = 0;
      let forceNext = false;
      let hasAnySticky = false;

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
        const sy = window.scrollY;
        for (const group of groups) {
          if (!forceAll && !group.isActive) continue;

          for (const state of group.cards) {
            let progress = 0;

            if (state.isSticky && state.next && state.sameColumn) {
              const cardTop = Math.max(state.stickTop, state.cardDocTop - sy);
              const nextTop = Math.max(
                state.nextStickTop,
                state.nextDocTop - sy
              );
              if (nextTop > cardTop - 1 && cardTop <= state.stickTop + 2) {
                const range = Math.max(1, state.height * 0.8);
                progress = clamp(1 - (nextTop - cardTop - 24) / range);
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

      const stopLoop = () => {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        lastTs = 0;
      };

      const step = (ts: number) => {
        rafId = 0;
        if (document.hidden) return;
        const dt = lastTs ? Math.min(50, ts - lastTs) : 16.67;
        lastTs = ts;
        const force = forceNext;
        forceNext = false;
        const needsMore = paint(force, reducedMotion, dt / 16.67);
        if (needsMore) {
          rafId = window.requestAnimationFrame(step);
        } else {
          lastTs = 0;
        }
      };

      const wake = (force = false) => {
        if (!hasAnySticky) return;
        if (force) forceNext = true;
        if (rafId || document.hidden) return;
        rafId = window.requestAnimationFrame(step);
      };

      const measure = () => {
        const portrait = portraitQuery.matches;
        const vh = window.innerHeight;
        const sy = window.scrollY;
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
          const rect = state.card.getBoundingClientRect();
          state.cardDocTop = rect.top + sy;
          state.centerX = rect.left + rect.width * 0.5;
        }

        const nextHasSticky = states.some((s) => s.isSticky);
        if (!nextHasSticky) {
          if (hasAnySticky) {
            stopLoop();
            for (const state of states) {
              state.targetProgress = 0;
              state.visualProgress = 0;
              writeCardVisual(state, 0);
            }
          }
          hasAnySticky = false;
          return;
        }
        hasAnySticky = true;

        for (const state of states) {
          if (state.next) {
            const nextState = stateByEl.get(state.next);
            if (nextState) {
              state.nextDocTop = nextState.cardDocTop;
              state.nextStickTop = nextState.stickTop;
              state.sameColumn =
                Math.abs(state.centerX - nextState.centerX) < 8;
            } else {
              state.sameColumn = false;
            }
          } else {
            state.sameColumn = false;
          }
        }

        const needsMore = paint(true, true, 1);
        if (needsMore) {
          wake();
        }
      };

      let observer: IntersectionObserver | null = null;
      if (typeof IntersectionObserver !== "undefined") {
        const containerToGroup = new Map<Element, CardGroup>(
          groups.map((g) => [g.container, g])
        );
        observer = new IntersectionObserver(
          (entries) => {
            if (!hasAnySticky) return;
            for (const entry of entries) {
              const group = containerToGroup.get(entry.target);
              if (!group) continue;
              const wasActive = group.isActive;
              group.isActive = entry.isIntersecting;
              if (group.isActive && !wasActive) {
                wake(true);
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

      const onScroll = () => {
        if (!hasAnySticky) return;
        wake();
      };
      const onVisibilityChange = () => {
        if (document.hidden) stopLoop();
        else wake(true);
      };
      const onPageHide = () => stopLoop();

      window.addEventListener("scroll", onScroll, { passive: true });
      document.addEventListener("visibilitychange", onVisibilityChange);
      window.addEventListener("pagehide", onPageHide, { passive: true });

      ScrollTrigger.addEventListener("refresh", measure);
      window.addEventListener("resize", measure, { passive: true });
      portraitQuery.addEventListener("change", measure);

      let resizeObserver: ResizeObserver | null = null;
      if (typeof ResizeObserver !== "undefined") {
        resizeObserver = new ResizeObserver((entries) => {
          const changed = entries.some((entry) => {
            const el = entry.target as HTMLElement;
            const state = stateByEl.get(el);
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
        stopLoop();
        window.removeEventListener("scroll", onScroll);
        document.removeEventListener("visibilitychange", onVisibilityChange);
        window.removeEventListener("pagehide", onPageHide);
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
