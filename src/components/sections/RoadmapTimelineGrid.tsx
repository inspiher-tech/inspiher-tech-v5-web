"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { resolveMilestoneTiming } from "@/data/eventConfig";
import { REDUCED_MOTION_QUERY } from "@/hooks/useMediaQuery";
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

function useSharedSecondClock(): number | null {
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    let timerId = 0;
    let disposed = false;

    const tick = () => {
      if (disposed || document.hidden) return;
      const current = Date.now();
      setNowMs(current);
      const delay = 1000 - (current % 1000) + 15;
      timerId = window.setTimeout(tick, delay);
    };

    const initFrame = window.requestAnimationFrame(() => {
      if (disposed) return;
      const current = Date.now();
      setNowMs(current);
      if (!document.hidden) {
        const delay = 1000 - (current % 1000) + 15;
        timerId = window.setTimeout(tick, delay);
      }
    });

    const onVisibilityChange = () => {
      window.clearTimeout(timerId);
      timerId = 0;
      if (!document.hidden && !disposed) {
        tick();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(initFrame);
      window.clearTimeout(timerId);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  return nowMs;
}

export function RoadmapTimelineGrid({ steps }: RoadmapTimelineGridProps) {
  const listRef = useRef<HTMLOListElement | null>(null);
  const nowMs = useSharedSecondClock();

  useEffect(() => {
    const listEl = listRef.current;
    if (!listEl) return;

    const slots = Array.from(
      listEl.querySelectorAll<HTMLElement>("[data-roadmap-slot]")
    );
    if (slots.length === 0) return;

    if (window.matchMedia(REDUCED_MOTION_QUERY).matches) {
      for (const el of slots) {
        el.dataset.revealState = "visible";
      }
      return;
    }

    gsap.registerPlugin(ScrollTrigger);

    const mm = gsap.matchMedia();

    mm.add("(max-width: 767px)", () => {
      slots.forEach((el, idx) => {
        el.dataset.revealState = "visible";
        gsap.set(el, { clearProps: "opacity,transform" });
        el.style.setProperty("--card-scale", "1");
        el.style.setProperty("--lift", "0px");
        el.style.setProperty("--card-opacity", "1");

        const nextSlot = slots[idx + 1];
        if (!nextSlot) return;

        ScrollTrigger.create({
          trigger: nextSlot,
          start: "top 88%",
          end: "top 18%",
          scrub: true,
          invalidateOnRefresh: true,
          onUpdate: (self) => {
            const p = self.progress;
            const scale = (1 - p * 0.06).toFixed(4);
            const lift = (-p * 8).toFixed(2);
            const dim = (1 - p * 0.26).toFixed(4);
            el.style.setProperty("--card-scale", scale);
            el.style.setProperty("--lift", `${lift}px`);
            el.style.setProperty("--card-dim", dim);
          },
          onLeaveBack: () => {
            el.style.setProperty("--card-scale", "1");
            el.style.setProperty("--lift", "0px");
            el.style.setProperty("--card-dim", "1");
          },
        });
      });

      return () => {
        slots.forEach((el) => {
          el.style.removeProperty("--card-scale");
          el.style.removeProperty("--lift");
          el.style.removeProperty("--card-dim");
        });
      };
    });

    mm.add("(min-width: 768px)", () => {
      slots.forEach((el) => {
        const rect = el.getBoundingClientRect();
        const initiallyVisible = rect.top <= window.innerHeight * 0.92;

        if (initiallyVisible) {
          gsap.set(el, { opacity: 1, y: 0, scale: 1, force3D: true });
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
            });
          },
          onRefresh: (self) => {
            if (
              self.progress > 0 ||
              el.getBoundingClientRect().top <= window.innerHeight * 0.91
            ) {
              gsap.set(el, { opacity: 1, y: 0, scale: 1, force3D: true });
              el.dataset.revealState = "visible";
            }
          },
        });
      });

      return () => {
        slots.forEach((el) => {
          gsap.set(el, { clearProps: "opacity,transform" });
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
        const timing =
          nowMs !== null ? resolveMilestoneTiming(step, nowMs) : null;
        const status: MilestoneStatus = timing?.status ?? "upcoming";
        const statusLabel = timing?.statusLabel ?? "UPCOMING";
        const countdownLabel = timing?.countdownLabel ?? "STARTS IN";
        const isCompleted = timing?.isCompleted ?? false;

        return (
          <li
            key={step.id}
            className={styles.stepSlot}
            style={{ "--stack-index": step.index } as CSSProperties}
            data-roadmap-slot
            data-milestone-id={step.id}
            data-start-at={step.startAt}
            data-end-at={step.endAt}
            data-status={status}
            data-hydrated={timing ? "true" : "false"}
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

                {isCompleted ? (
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
