"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import type { PastEventsMeta, ResolvedPastEventItem } from "@/data/pastEvents";
import { TitleWords } from "./TitleWords";
import styles from "./PastEventsSection.module.css";

interface PastEventsSectionProps {
  meta: PastEventsMeta;
  items: readonly ResolvedPastEventItem[];
}

type SlideSlot =
  | "center"
  | "prev"
  | "next"
  | "far-left"
  | "far-right"
  | "park-left"
  | "park-right";

const SLIDE_DURATION_MS = 1800;
const RESUME_AFTER_TOUCH_MS = 900;
const TAG_READ_PAUSE_MS = 1800;
const SWIPE_THRESHOLD_PX = 36;

function getSlideSlot(
  index: number,
  activeIndex: number,
  total: number,
  direction: 1 | -1
): SlideSlot {
  if (total <= 1 || index === activeIndex) return "center";
  const forward = (index - activeIndex + total) % total;
  const backward = (activeIndex - index + total) % total;

  if (forward === 1) return "next";
  if (backward === 1) return "prev";
  if (forward === 2 && backward !== 2) return "far-right";
  if (backward === 2 && forward !== 2) return "far-left";
  return direction >= 0 ? "park-right" : "park-left";
}

function PastEventVisual({
  item,
  index,
  failed,
  onError,
}: {
  item: ResolvedPastEventItem;
  index: number;
  failed: boolean;
  onError: () => void;
}) {
  if (item.hasImage && item.resolvedSrc && !failed) {
    return (
      <>
        <img
          className={styles.cardMedia}
          src={item.resolvedSrc}
          alt={item.alt}
          style={
            item.objectPosition ? { objectPosition: item.objectPosition } : undefined
          }
          loading={index <= 1 ? "eager" : "lazy"}
          decoding="async"
          draggable={false}
          onError={onError}
        />
        <figcaption className={styles.editionPill}>{item.edition}</figcaption>
      </>
    );
  }

  return (
    <div className={styles.placeholder} aria-label={item.alt}>
      <span className={styles.watermark} aria-hidden="true">
        {item.shortEdition}
      </span>
      <span className={styles.editionLabel}>{item.edition}</span>
    </div>
  );
}

export function PastEventsSection({ meta, items }: PastEventsSectionProps) {
  const total = items.length;
  const [activeIndex, setActiveIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [revealedSlideId, setRevealedSlideId] = useState<string | null>(null);
  const [failedIds, setFailedIds] = useState<ReadonlySet<string>>(
    () => new Set()
  );

  const sectionRef = useRef<HTMLElement | null>(null);
  const activeFillRef = useRef<HTMLSpanElement | null>(null);
  const isInViewRef = useRef(false);
  const isHoveredRef = useRef(false);
  const isInteractingRef = useRef(false);
  const wasSwipeRef = useRef(false);
  const elapsedMsRef = useRef(0);
  const lastTickRef = useRef(0);
  const resumeTimerRef = useRef<number | null>(null);
  const syncLoopRef = useRef<() => void>(() => {});
  const reducedMotionRef = useRef(false);

  const dragStartXRef = useRef<number | null>(null);
  const dragStartYRef = useRef<number | null>(null);
  const dragDeltaXRef = useRef(0);
  const dragAxisRef = useRef<"none" | "x" | "y">("none");

  const clearResumeTimer = useCallback(() => {
    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
  }, []);

  const resetProgressVisual = useCallback(() => {
    elapsedMsRef.current = 0;
    lastTickRef.current = performance.now();
    if (activeFillRef.current) {
      activeFillRef.current.style.transform = "scaleX(0)";
    }
  }, []);

  const markFailed = useCallback((id: string) => {
    setFailedIds((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  }, []);

  const goTo = useCallback(
    (nextIndex: number, explicitDir?: 1 | -1) => {
      if (total === 0) return;
      const wrapped = ((nextIndex % total) + total) % total;
      if (wrapped === activeIndex) {
        resetProgressVisual();
        return;
      }
      const forwardDist = (wrapped - activeIndex + total) % total;
      const backwardDist = (activeIndex - wrapped + total) % total;
      setDirection(explicitDir ?? (forwardDist <= backwardDist ? 1 : -1));
      setRevealedSlideId(null);
      resetProgressVisual();
      setActiveIndex(wrapped);
    },
    [activeIndex, total, resetProgressVisual]
  );

  const goNext = useCallback(() => goTo(activeIndex + 1, 1), [activeIndex, goTo]);
  const goPrev = useCallback(() => goTo(activeIndex - 1, -1), [activeIndex, goTo]);

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        goPrev();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        goNext();
      }
    },
    [goPrev, goNext]
  );

  const handlePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.button !== 0 && event.pointerType === "mouse") return;
      clearResumeTimer();
      dragStartXRef.current = event.clientX;
      dragStartYRef.current = event.clientY;
      dragDeltaXRef.current = 0;
      dragAxisRef.current = "none";
      if (event.pointerType !== "mouse") {
        isInteractingRef.current = true;
        syncLoopRef.current();
      }
    },
    [clearResumeTimer]
  );

  const handlePointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (dragStartXRef.current === null || dragStartYRef.current === null) return;
      const dx = event.clientX - dragStartXRef.current;
      const dy = event.clientY - dragStartYRef.current;

      if (dragAxisRef.current === "none" && (Math.abs(dx) > 6 || Math.abs(dy) > 6)) {
        dragAxisRef.current = Math.abs(dx) >= Math.abs(dy) ? "x" : "y";
      }

      if (dragAxisRef.current === "x") {
        dragDeltaXRef.current = dx;
      }
    },
    []
  );

  const finishDrag = useCallback(
    (isTouch: boolean) => {
      if (dragStartXRef.current === null) return;
      const dx = dragAxisRef.current === "x" ? dragDeltaXRef.current : 0;
      dragStartXRef.current = null;
      dragStartYRef.current = null;
      dragDeltaXRef.current = 0;
      dragAxisRef.current = "none";

      wasSwipeRef.current = Math.abs(dx) >= SWIPE_THRESHOLD_PX;
      if (wasSwipeRef.current) {
        if (dx < 0) goNext();
        else goPrev();
      }

      if (isTouch) {
        clearResumeTimer();
        resumeTimerRef.current = window.setTimeout(() => {
          resumeTimerRef.current = null;
          isInteractingRef.current = false;
          lastTickRef.current = performance.now();
          syncLoopRef.current();
        }, RESUME_AFTER_TOUCH_MS);
      } else {
        isInteractingRef.current = false;
        lastTickRef.current = performance.now();
        syncLoopRef.current();
      }
    },
    [clearResumeTimer, goNext, goPrev]
  );

  const handleCardPointerEnter = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.pointerType === "mouse") {
        isHoveredRef.current = true;
        syncLoopRef.current();
      }
    },
    []
  );

  const handleCardPointerLeave = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.pointerType === "mouse") {
        isHoveredRef.current = false;
        lastTickRef.current = performance.now();
        syncLoopRef.current();
      }
    },
    []
  );

  const handleCenterCardClick = useCallback(
    (itemId: string) => {
      if (wasSwipeRef.current) {
        wasSwipeRef.current = false;
        return;
      }
      setRevealedSlideId((prev) => {
        const opening = prev !== itemId;
        clearResumeTimer();
        if (opening) {
          isInteractingRef.current = true;
          syncLoopRef.current();
          resumeTimerRef.current = window.setTimeout(() => {
            resumeTimerRef.current = null;
            isInteractingRef.current = false;
            lastTickRef.current = performance.now();
            syncLoopRef.current();
          }, TAG_READ_PAUSE_MS);
        } else {
          isInteractingRef.current = false;
          lastTickRef.current = performance.now();
          syncLoopRef.current();
        }
        return opening ? itemId : null;
      });
    },
    [clearResumeTimer]
  );

  // Track section visibility so progress loop only runs while in view
  useEffect(() => {
    const sec = sectionRef.current;
    if (!sec) return;
    if (typeof IntersectionObserver === "undefined") {
      isInViewRef.current = true;
      syncLoopRef.current();
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        isInViewRef.current = entry.isIntersecting;
        if (entry.isIntersecting) {
          lastTickRef.current = performance.now();
        }
        syncLoopRef.current();
      },
      { threshold: 0.1 }
    );
    observer.observe(sec);
    return () => observer.disconnect();
  }, []);

  // Reset visual fill right after activeIndex changes
  useEffect(() => {
    if (activeFillRef.current) {
      activeFillRef.current.style.transform = reducedMotionRef.current
        ? "scaleX(1)"
        : "scaleX(0)";
    }
  }, [activeIndex]);

  // On-demand 60fps progress loop: cancels rAF completely when offscreen, hovered, hidden, or paused
  useEffect(() => {
    if (total <= 1) return;
    const reducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedMotionRef.current = reducedQuery.matches;

    let rafId = 0;
    let disposed = false;

    const shouldRun = () =>
      !disposed &&
      isInViewRef.current &&
      !isHoveredRef.current &&
      !isInteractingRef.current &&
      !document.hidden &&
      !reducedMotionRef.current;

    const stopLoop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const tick = (now: number) => {
      rafId = 0;
      if (!shouldRun()) return;

      const dt = Math.min(Math.max(0, now - lastTickRef.current), 64);
      lastTickRef.current = now;
      elapsedMsRef.current += dt;
      const progress = Math.min(1, elapsedMsRef.current / SLIDE_DURATION_MS);

      if (activeFillRef.current) {
        activeFillRef.current.style.transform = `scaleX(${progress.toFixed(4)})`;
      }

      if (elapsedMsRef.current >= SLIDE_DURATION_MS) {
        elapsedMsRef.current = 0;
        setDirection(1);
        setRevealedSlideId(null);
        setActiveIndex((prev) => (prev + 1) % total);
      }

      if (shouldRun()) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const syncLoop = () => {
      if (shouldRun()) {
        if (!rafId) {
          lastTickRef.current = performance.now();
          rafId = window.requestAnimationFrame(tick);
        }
      } else {
        stopLoop();
      }
    };

    syncLoopRef.current = syncLoop;
    syncLoop();

    const onVisibilityChange = () => syncLoop();
    const onPageHide = () => stopLoop();
    const onPageShow = () => syncLoop();
    const onReducedChange = () => {
      reducedMotionRef.current = reducedQuery.matches;
      if (reducedMotionRef.current && activeFillRef.current) {
        activeFillRef.current.style.transform = "scaleX(1)";
      }
      syncLoop();
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", onPageHide, { passive: true });
    window.addEventListener("pageshow", onPageShow, { passive: true });
    reducedQuery.addEventListener("change", onReducedChange);

    return () => {
      disposed = true;
      stopLoop();
      syncLoopRef.current = () => {};
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("pageshow", onPageShow);
      reducedQuery.removeEventListener("change", onReducedChange);
    };
  }, [total]);

  useEffect(() => () => clearResumeTimer(), [clearResumeTimer]);

  if (total === 0) return null;

  return (
    <section
      ref={sectionRef}
      className={`sec ${styles.section}`}
      id={meta.id}
      aria-label="Past events"
    >
      <div className="eyebrow centered wrap">
        <i aria-hidden="true" />
        <b>{meta.badge}</b>
        <i aria-hidden="true" />
      </div>
      <div className="wrap">
        <header className={styles.header}>
          <TitleWords lead={meta.titleLead} em={meta.titleEm} />
          <p className={`lead ${styles.subtitle}`} data-rise>
            {meta.subtitle}
          </p>
        </header>
      </div>

      <div
        className={styles.carousel}
        role="region"
        aria-roledescription="carousel"
        aria-label="Past InspiHER{Tech} events"
        tabIndex={0}
        onKeyDown={handleKeyDown}
        data-past-events-carousel
      >
        {/* Unified circular 3-card stage for mobile, tablet, and desktop (zero DOM duplication) */}
        <div className={styles.stageWrap}>
          <div
            className={styles.viewport}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={(e) => finishDrag(e.pointerType !== "mouse")}
            onPointerCancel={(e) => finishDrag(e.pointerType !== "mouse")}
          >
            {items.map((item, idx) => {
              const pos = getSlideSlot(idx, activeIndex, total, direction);
              const isCenter = pos === "center";
              const isVisible = isCenter || pos === "prev" || pos === "next";
              const isSide = pos === "prev" || pos === "next";
              return (
                <div
                  key={item.id}
                  className={styles.slide}
                  data-pos={pos}
                  data-tag-open={
                    isCenter && revealedSlideId === item.id ? "true" : "false"
                  }
                  data-slide-index={idx}
                  aria-hidden={!isVisible}
                  onPointerEnter={isVisible ? handleCardPointerEnter : undefined}
                  onPointerLeave={isVisible ? handleCardPointerLeave : undefined}
                  onClick={
                    isSide
                      ? () => goTo(idx, pos === "next" ? 1 : -1)
                      : isCenter
                        ? () => handleCenterCardClick(item.id)
                        : undefined
                  }
                >
                  <figure className={styles.card}>
                    <PastEventVisual
                      item={item}
                      index={idx}
                      failed={failedIds.has(item.id)}
                      onError={() => markFailed(item.id)}
                    />
                  </figure>
                </div>
              );
            })}
          </div>
        </div>

        {/* Live synced progress indicators */}
        <div className={styles.indicators} role="group" aria-label="Slide controls">
          {items.map((item, idx) => {
            const isCurrent = idx === activeIndex;
            return (
              <button
                key={item.id}
                type="button"
                className={styles.indicator}
                aria-label={`Go to slide ${idx + 1}: ${item.edition}`}
                aria-current={isCurrent ? "true" : undefined}
                onClick={() => goTo(idx)}
                data-past-events-dot={idx}
              >
                <span
                  ref={isCurrent ? activeFillRef : undefined}
                  className={styles.indicatorFill}
                  aria-hidden="true"
                />
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
