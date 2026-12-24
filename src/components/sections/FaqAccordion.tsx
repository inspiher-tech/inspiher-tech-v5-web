"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useSiteExperience } from "@/components/layout/SiteExperienceProvider";
import { REDUCED_MOTION_QUERY } from "@/hooks/useMediaQuery";
import type { FaqItem } from "@/types/site";
import styles from "./FaqSection.module.css";

interface FaqAccordionProps {
  items: readonly FaqItem[];
}

interface AccordionItemState {
  readonly isOpen: boolean;
  readonly autoOpened: boolean;
  readonly userInteracted: boolean;
}

const EXPAND_STAGGER_MS = 110;
const COLLAPSE_STAGGER_MS = 85;
const TRANSITION_SETTLE_MS = 460;

export function FaqAccordion({ items }: FaqAccordionProps) {
  const baseId = useId();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const timersRef = useRef<number[]>([]);
  const refreshTimerRef = useRef<number | null>(null);
  const phaseRef = useRef<"idle" | "expanded" | "collapsed">("idle");
  const { refreshTriggers } = useSiteExperience();

  const [itemStates, setItemStates] = useState<AccordionItemState[]>(() =>
    items.map(() => ({
      isOpen: false,
      autoOpened: false,
      userInteracted: false,
    }))
  );

  const clearStaggerTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const scheduleRefresh = useCallback(() => {
    if (refreshTimerRef.current !== null) {
      window.clearTimeout(refreshTimerRef.current);
    }
    refreshTimerRef.current = window.setTimeout(() => {
      refreshTimerRef.current = null;
      refreshTriggers();
    }, TRANSITION_SETTLE_MS);
  }, [refreshTriggers]);

  const handleToggle = useCallback(
    (index: number) => {
      setItemStates((prev) =>
        prev.map((state, idx) =>
          idx === index
            ? {
                isOpen: !state.isOpen,
                autoOpened: false,
                userInteracted: true,
              }
            : state
        )
      );
      scheduleRefresh();
    },
    [scheduleRefresh]
  );

  useEffect(() => {
    const container = rootRef.current;
    if (!container || items.length === 0) return;

    const reducedMotion = window.matchMedia(REDUCED_MOTION_QUERY).matches;
    if (reducedMotion) {
      const frameId = window.requestAnimationFrame(() => {
        setItemStates(
          items.map((item) => ({
            isOpen: Boolean(item.defaultOpen),
            autoOpened: false,
            userInteracted: false,
          }))
        );
      });
      return () => window.cancelAnimationFrame(frameId);
    }

    gsap.registerPlugin(ScrollTrigger);

    const sectionEl =
      container.closest<HTMLElement>("[data-faq-sheet]") ?? container;

    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: sectionEl,
        start: "top 74%",
        onEnter: () => {
          if (phaseRef.current === "expanded") return;
          phaseRef.current = "expanded";
          clearStaggerTimers();

          items.forEach((_item, idx) => {
            const timerId = window.setTimeout(() => {
              setItemStates((prev) =>
                prev.map((state, currentIdx) => {
                  if (currentIdx !== idx) return state;
                  if (state.userInteracted || state.isOpen) return state;
                  return {
                    isOpen: true,
                    autoOpened: true,
                    userInteracted: false,
                  };
                })
              );
              if (idx === items.length - 1) {
                scheduleRefresh();
              }
            }, idx * EXPAND_STAGGER_MS);
            timersRef.current.push(timerId);
          });
        },
        onLeaveBack: () => {
          if (phaseRef.current !== "expanded") return;
          phaseRef.current = "collapsed";
          clearStaggerTimers();

          for (let step = 0; step < items.length; step += 1) {
            const targetIdx = items.length - 1 - step;
            const timerId = window.setTimeout(() => {
              setItemStates((prev) =>
                prev.map((state, currentIdx) => {
                  if (currentIdx !== targetIdx) return state;
                  if (!state.autoOpened || !state.isOpen) return state;
                  return {
                    isOpen: false,
                    autoOpened: false,
                    userInteracted: false,
                  };
                })
              );
              if (step === items.length - 1) {
                scheduleRefresh();
              }
            }, step * COLLAPSE_STAGGER_MS);
            timersRef.current.push(timerId);
          }
        },
      });
    }, container);

    return () => {
      clearStaggerTimers();
      if (refreshTimerRef.current !== null) {
        window.clearTimeout(refreshTimerRef.current);
        refreshTimerRef.current = null;
      }
      ctx.revert();
    };
  }, [items, clearStaggerTimers, scheduleRefresh]);

  return (
    <div ref={rootRef} className={styles.list}>
      {items.map((item, index) => {
        const state = itemStates[index] ?? {
          isOpen: false,
          autoOpened: false,
          userInteracted: false,
        };
        const triggerId = `${baseId}-trigger-${index}`;
        const panelId = `${baseId}-panel-${index}`;

        return (
          <div
            key={item.question}
            className={styles.item}
            data-open={state.isOpen ? "true" : "false"}
            data-auto-opened={state.autoOpened ? "true" : "false"}
            data-faq-item
            data-rise
          >
            <h3 className={styles.questionHeading}>
              <button
                type="button"
                id={triggerId}
                className={styles.trigger}
                aria-expanded={state.isOpen}
                aria-controls={panelId}
                onClick={() => handleToggle(index)}
              >
                <span>{item.question}</span>
              </button>
            </h3>
            <div
              id={panelId}
              role="region"
              aria-labelledby={triggerId}
              aria-hidden={!state.isOpen}
              className={styles.panel}
            >
              <div className={styles.panelInner}>
                <div className={styles.panelContent}>
                  {item.answerLines ? (
                    <ul className={styles.answerLines}>
                      {item.answerLines.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  ) : (
                    <p>{item.answer}</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

