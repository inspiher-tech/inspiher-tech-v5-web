"use client";

import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { resolveMilestoneTiming } from "@/data/eventConfig";
import {
  REGISTRATION_OPEN,
  REGISTRATION_OPENING_TIME_LABEL,
} from "@/data/site";
import { MOBILE_FLOW_QUERY, REDUCED_MOTION_QUERY } from "@/hooks/useMediaQuery";
import type { MilestoneStatus, RoadmapStep } from "@/types/site";
import styles from "./RoadmapSection.module.css";

interface RoadmapTimelineGridProps {
  steps: readonly RoadmapStep[];
}

const STATUS_CLASS: Record<MilestoneStatus, string> = {
  upcoming: styles.statusUpcoming ?? "",
  active: styles.statusActive ?? "",
  closing: styles.statusClosing ?? "",
  completed: styles.statusCompleted ?? "",
};

function useSharedSecondClock(
  targetRef: RefObject<HTMLOListElement | null>
): number | null {
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    let timerId = 0;
    let disposed = false;
    let isInView = true;

    const clearTimer = () => {
      if (timerId) {
        window.clearTimeout(timerId);
        timerId = 0;
      }
    };

    const tick = () => {
      if (disposed || document.hidden || !isInView) return;
      const current = Date.now();
      setNowMs(current);
      const delay = 1000 - (current % 1000) + 15;
      timerId = window.setTimeout(tick, delay);
    };

    const initFrame = window.requestAnimationFrame(() => {
      if (disposed) return;
      const current = Date.now();
      setNowMs(current);
      if (!document.hidden && isInView) {
        const delay = 1000 - (current % 1000) + 15;
        timerId = window.setTimeout(tick, delay);
      }
    });

    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== "undefined" && targetRef.current) {
      observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          isInView = entry.isIntersecting;
          clearTimer();
          if (isInView && !document.hidden && !disposed) {
            tick();
          }
        },
        { rootMargin: "200px 0px" }
      );
      observer.observe(targetRef.current);
    }

    const onVisibilityChange = () => {
      clearTimer();
      if (!document.hidden && isInView && !disposed) {
        tick();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(initFrame);
      clearTimer();
      observer?.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [targetRef]);

  return nowMs;
}

export function RoadmapTimelineGrid({ steps }: RoadmapTimelineGridProps) {
  const listRef = useRef<HTMLOListElement | null>(null);
  const nowMs = useSharedSecondClock(listRef);

  useEffect(() => {
    const listEl = listRef.current;
    if (!listEl) return;

    const slots = Array.from(
      listEl.querySelectorAll<HTMLElement>("[data-roadmap-slot]")
    );
    if (slots.length === 0) return;

    const resetStaticSlots = () => {
      for (const el of slots) {
        el.dataset.revealState = "visible";
        gsap.set(el, { clearProps: "opacity,transform,willChange" });
        el.style.removeProperty("--card-scale");
        el.style.removeProperty("--lift");
        el.style.removeProperty("--card-dim");
        el.style.removeProperty("--card-opacity");
      }
    };

    if (window.matchMedia(REDUCED_MOTION_QUERY).matches) {
      resetStaticSlots();
      return;
    }

    gsap.registerPlugin(ScrollTrigger);

    const mm = gsap.matchMedia();

    mm.add(MOBILE_FLOW_QUERY, () => {
      slots.forEach((el) => {
        el.style.removeProperty("--card-scale");
        el.style.removeProperty("--lift");
        el.style.removeProperty("--card-dim");
        el.style.removeProperty("--card-opacity");

        const rect = el.getBoundingClientRect();
        if (rect.top <= window.innerHeight * 0.93) {
          gsap.set(el, { clearProps: "opacity,transform,willChange" });
          el.dataset.revealState = "visible";
          return;
        }

        gsap.set(el, { opacity: 0, y: 22, force3D: true });
        el.dataset.revealState = "hidden";

        ScrollTrigger.create({
          trigger: el,
          start: "top 93%",
          once: true,
          onEnter: () => {
            el.dataset.revealState = "visible";
            gsap.to(el, {
              opacity: 1,
              y: 0,
              duration: 0.52,
              ease: "power3.out",
              force3D: true,
              overwrite: "auto",
              clearProps: "transform,opacity,willChange",
            });
          },
          onRefresh: (self) => {
            if (
              self.progress > 0 ||
              el.getBoundingClientRect().top <= window.innerHeight * 0.93
            ) {
              el.dataset.revealState = "visible";
              gsap.set(el, { clearProps: "opacity,transform,willChange" });
            }
          },
        });
      });

      return () => {
        resetStaticSlots();
      };
    });

    mm.add("(min-width: 769px) and (pointer: fine)", () => {
      slots.forEach((el) => {
        const rect = el.getBoundingClientRect();
        const initiallyVisible = rect.top <= window.innerHeight * 0.92;

        if (initiallyVisible) {
          gsap.set(el, { opacity: 1, y: 0, scale: 1, force3D: true, clearProps: "willChange" });
          el.dataset.revealState = "visible";
        } else {
          gsap.set(el, { opacity: 0, y: 28, scale: 0.985, force3D: true });
          el.dataset.revealState = "hidden";
        }

        ScrollTrigger.create({
          trigger: el,
          start: "top 91%",
          end: "bottom 10%",
          invalidateOnRefresh: true,
          onEnter: () => {
            el.dataset.revealState = "visible";
            gsap.to(el, {
              opacity: 1,
              y: 0,
              scale: 1,
              duration: 0.56,
              ease: "power3.out",
              force3D: true,
              overwrite: "auto",
              clearProps: "willChange",
            });
          },
          onEnterBack: () => {
            el.dataset.revealState = "visible";
            gsap.to(el, {
              opacity: 1,
              y: 0,
              scale: 1,
              duration: 0.42,
              ease: "power3.out",
              force3D: true,
              overwrite: "auto",
              clearProps: "willChange",
            });
          },
          onLeaveBack: () => {
            el.dataset.revealState = "reversed";
            gsap.to(el, {
              opacity: 0,
              y: 24,
              scale: 0.985,
              duration: 0.34,
              ease: "power2.in",
              force3D: true,
              overwrite: "auto",
              clearProps: "willChange",
            });
          },
          onRefresh: (self) => {
            if (
              self.progress > 0 ||
              el.getBoundingClientRect().top <= window.innerHeight * 0.91
            ) {
              gsap.set(el, { opacity: 1, y: 0, scale: 1, force3D: true, clearProps: "willChange" });
              el.dataset.revealState = "visible";
            }
          },
        });
      });

      return () => {
        slots.forEach((el) => {
          gsap.set(el, { clearProps: "opacity,transform,willChange" });
        });
      };
    });

    return () => {
      mm.revert();
    };
  }, [steps]);

  return (
    <ol ref={listRef} className={styles.sessions}>
      {steps.map((step) => {
        const isRegistrationLocked =
          step.id === "registrations" && !REGISTRATION_OPEN;
        const timing =
          !isRegistrationLocked && nowMs !== null
            ? resolveMilestoneTiming(step, nowMs)
            : null;
        const status: MilestoneStatus = isRegistrationLocked
          ? "upcoming"
          : (timing?.status ?? "upcoming");
        const statusAttr = isRegistrationLocked ? "scheduled" : status;
        const statusLabel = isRegistrationLocked
          ? "SCHEDULED"
          : (timing?.statusLabel ?? "UPCOMING");
        const countdownLabel = isRegistrationLocked
          ? "OPENING TIME"
          : (timing?.countdownLabel ?? "STARTS IN");
        const isCompleted = !isRegistrationLocked && (timing?.isCompleted ?? false);

        return (
          <li
            key={step.id}
            className={styles.stepSlot}
            style={{ "--stack-index": step.index } as CSSProperties}
            data-roadmap-slot
            data-milestone-id={step.id}
            data-start-at={step.startAt}
            data-end-at={step.endAt}
            data-status={statusAttr}
            data-hydrated={isRegistrationLocked || timing ? "true" : "false"}
          >
            <article
              className={`${styles.step} ${step.isFinal ? styles.stepFinal : ""} card spot`}
            >
              {/* Row 1: Index + Compact Stage Eyebrow + Auto-Derived Status Badge */}
              <div className={styles.rowTop}>
                <div className={styles.eyebrowGroup}>
                  <span className={styles.stepIndex} aria-hidden="true">
                    {step.numberLabel}
                  </span>
                  <span className={styles.stageEyebrow}>{step.stageLabel}</span>
                </div>
                <span
                  className={`${styles.statusBadge} ${STATUS_CLASS[status]}`}
                >
                  <span className={styles.statusDot} aria-hidden="true" />
                  {statusLabel}
                </span>
              </div>

              {/* Row 2: Primary Participant Outcome Heading */}
              <h3 className={styles.outcomeTitle}>{step.outcomeTitle}</h3>

              {/* Row 3: Concise Handbook Summary */}
              <p className={styles.stepSummary}>{step.description}</p>

              {/* Row 4: Unified Date/Time Window + Live Tabular Countdown */}
              <div
                className={styles.scheduleRow}
                data-card-countdown={step.id}
                data-countdown-label={countdownLabel}
                data-countdown-target={timing?.targetIso ?? step.startAt}
              >
                <p className={styles.dateRange}>
                  <span className={styles.dateDot} aria-hidden="true" />
                  <time dateTime={step.startAt}>{step.dateRangeLabel}</time>
                </p>

                {isRegistrationLocked ? (
                  <div
                    className={styles.timerGroup}
                    data-registration-locked-schedule
                  >
                    <span className={styles.countdownLabel}>
                      {countdownLabel}
                    </span>
                    <span
                      className={`${styles.countdownStatePill} ${styles.countdownScheduled}`}
                    >
                      {REGISTRATION_OPENING_TIME_LABEL}
                    </span>
                  </div>
                ) : isCompleted ? (
                  <span
                    className={`${styles.countdownStatePill} ${styles.countdownCompleted}`}
                  >
                    COMPLETED
                  </span>
                ) : (
                  <div className={styles.timerGroup}>
                    <span className={styles.countdownLabel}>
                      {countdownLabel}
                    </span>
                    <div
                      className={styles.countdownDigits}
                      aria-label={`${step.outcomeTitle} countdown`}
                    >
                      <span className={styles.timeUnit}>
                        <b>{timing?.dd ?? "--"}</b>
                        <small>D</small>
                      </span>
                      <span className={styles.colon} aria-hidden="true">
                        :
                      </span>
                      <span className={styles.timeUnit}>
                        <b>{timing?.hh ?? "--"}</b>
                        <small>H</small>
                      </span>
                      <span className={styles.colon} aria-hidden="true">
                        :
                      </span>
                      <span className={styles.timeUnit}>
                        <b>{timing?.mm ?? "--"}</b>
                        <small>M</small>
                      </span>
                      <span className={styles.colon} aria-hidden="true">
                        :
                      </span>
                      <span className={styles.timeUnit}>
                        <b>{timing?.ss ?? "--"}</b>
                        <small>S</small>
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Row 5: Single Venue / Mode Pill */}
              <div className={styles.rowFooter}>
                <span className={styles.venuePill}>{step.venuePill}</span>
              </div>
            </article>
          </li>
        );
      })}
    </ol>
  );
}
