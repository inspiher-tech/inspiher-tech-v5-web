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

type DesktopSlotPosition =
  | "center"
  | "prev"
  | "next"
  | "hidden-left"
  | "hidden-right";

const AUTO_SCROLL_INTERVAL_MS = 3600;
const RESUME_AFTER_INTERACTION_MS = 3500;

function getRelativePosition(
  index: number,
  activeIndex: number,
  total: number
): DesktopSlotPosition {
  if (total <= 1 || index === activeIndex) return "center";
  const forward = (index - activeIndex + total) % total;
  const backward = (activeIndex - index + total) % total;
  if (forward === 1) return "next";
  if (backward === 1) return "prev";
  return forward <= backward ? "hidden-right" : "hidden-left";
}

function PastEventVisual({
  item,
  failed,
  onError,
}: {
  item: ResolvedPastEventItem;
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
          style={item.objectPosition ? { objectPosition: item.objectPosition } : undefined}
          loading="eager"
          decoding="async"
          draggable={false}
          onError={onError}
        />
        <figcaption className={styles.editionPill}>
          {item.edition}
        </figcaption>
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
  const [isPaused, setIsPaused] = useState(false);
  const [failedIds, setFailedIds] = useState<ReadonlySet<string>>(() => new Set());
  const sectionRef = useRef<HTMLElement | null>(null);
  const isInViewRef = useRef(false);
  const mobileTrackRef = useRef<HTMLDivElement | null>(null);
  const mobileSlideRefs = useRef<Array<HTMLDivElement | null>>([]);
  const dragStartXRef = useRef<number | null>(null);
  const dragDeltaXRef = useRef(0);
  const scrollRafRef = useRef(0);
  const resumeTimerRef = useRef<number | null>(null);

  const clearResumeTimer = useCallback(() => {
    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
  }, []);

  const pauseTemporarily = useCallback(() => {
    clearResumeTimer();
    setIsPaused(true);
    resumeTimerRef.current = window.setTimeout(() => {
      resumeTimerRef.current = null;
      setIsPaused(false);
    }, RESUME_AFTER_INTERACTION_MS);
  }, [clearResumeTimer]);

  const markFailed = useCallback((id: string) => {
    setFailedIds((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  }, []);

  const scrollMobileTo = useCallback((index: number) => {
    const track = mobileTrackRef.current;
    const slide = mobileSlideRefs.current[index];
    if (!track || !slide || window.innerWidth >= 1024) return;
    const targetLeft =
      slide.offsetLeft - (track.clientWidth - slide.offsetWidth) / 2;
    track.scrollTo({
      left: Math.max(0, targetLeft),
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  }, []);

  const goTo = useCallback(
    (nextIndex: number, userTriggered = false) => {
      if (total === 0) return;
      const wrapped = ((nextIndex % total) + total) % total;
      setActiveIndex(wrapped);
      scrollMobileTo(wrapped);
      if (userTriggered) {
        pauseTemporarily();
      }
    },
    [total, scrollMobileTo, pauseTemporarily]
  );

  const goPrev = useCallback(
    () => goTo(activeIndex - 1, true),
    [activeIndex, goTo]
  );
  const goNext = useCallback(
    () => goTo(activeIndex + 1, true),
    [activeIndex, goTo]
  );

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
      dragStartXRef.current = event.clientX;
      dragDeltaXRef.current = 0;
      clearResumeTimer();
      setIsPaused(true);
    },
    [clearResumeTimer]
  );

  const handlePointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (dragStartXRef.current === null) return;
      dragDeltaXRef.current = event.clientX - dragStartXRef.current;
    },
    []
  );

  const handlePointerUp = useCallback(() => {
    if (dragStartXRef.current === null) return;
    const dx = dragDeltaXRef.current;
    dragStartXRef.current = null;
    dragDeltaXRef.current = 0;
    if (Math.abs(dx) > 48) {
      if (dx < 0) goNext();
      else goPrev();
    } else {
      pauseTemporarily();
    }
  }, [goNext, goPrev, pauseTemporarily]);

  // Track section visibility so auto-scroll only runs while in view
  useEffect(() => {
    const sec = sectionRef.current;
    if (!sec) return;
    if (typeof IntersectionObserver === "undefined") {
      isInViewRef.current = true;
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        isInViewRef.current = entry.isIntersecting;
      },
      { threshold: 0.1 }
    );
    observer.observe(sec);
    return () => observer.disconnect();
  }, []);

  // Gentle auto-scroll interval (pauses on hover, touch, focus, hidden tab, or reduced motion)
  useEffect(() => {
    if (total <= 1 || isPaused) return;
    const reducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reducedQuery.matches) return;

    const timer = window.setInterval(() => {
      if (!isInViewRef.current || document.hidden || reducedQuery.matches) return;
      setActiveIndex((prev) => {
        const next = (prev + 1) % total;
        scrollMobileTo(next);
        return next;
      });
    }, AUTO_SCROLL_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [total, isPaused, scrollMobileTo]);

  // Track mobile native scroll-snap active slide passively
  useEffect(() => {
    const track = mobileTrackRef.current;
    if (!track) return;

    const updateActiveFromScroll = () => {
      scrollRafRef.current = 0;
      const trackCenter = track.scrollLeft + track.clientWidth / 2;
      let closestIdx = 0;
      let closestDist = Number.POSITIVE_INFINITY;

      mobileSlideRefs.current.forEach((slide, idx) => {
        if (!slide) return;
        const slideCenter = slide.offsetLeft + slide.offsetWidth / 2;
        const dist = Math.abs(slideCenter - trackCenter);
        if (dist < closestDist) {
          closestDist = dist;
          closestIdx = idx;
        }
      });

      setActiveIndex((prev) => (prev === closestIdx ? prev : closestIdx));
    };

    const onScroll = () => {
      if (scrollRafRef.current) return;
      scrollRafRef.current = window.requestAnimationFrame(updateActiveFromScroll);
    };

    track.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      track.removeEventListener("scroll", onScroll);
      if (scrollRafRef.current) {
        window.cancelAnimationFrame(scrollRafRef.current);
      }
    };
  }, []);

  useEffect(() => () => clearResumeTimer(), [clearResumeTimer]);

  if (total === 0) return null;

  return (
    <section
      ref={sectionRef}
      className={`sec ${styles.section}`}
      id={meta.id}
      aria-label="Past events"
    >
      <div className="wrap">
        <header className={styles.header}>
          <span className={styles.badgePill}>{meta.badge}</span>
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
        onMouseEnter={() => {
          clearResumeTimer();
          setIsPaused(true);
        }}
        onMouseLeave={() => {
          clearResumeTimer();
          setIsPaused(false);
        }}
        onFocus={() => {
          clearResumeTimer();
          setIsPaused(true);
        }}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) {
            clearResumeTimer();
            setIsPaused(false);
          }
        }}
        data-past-events-carousel
      >
        {/* Desktop 3-card centered stage (no arrows) */}
        <div className={styles.desktopStageWrap}>
          <div
            className={styles.desktopViewport}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          >
            {items.map((item, idx) => {
              const pos = getRelativePosition(idx, activeIndex, total);
              const isSide = pos === "prev" || pos === "next";
              return (
                <div
                  key={item.id}
                  className={styles.desktopSlide}
                  data-pos={pos}
                  data-slide-index={idx}
                  aria-hidden={pos === "hidden-left" || pos === "hidden-right"}
                  onClick={isSide ? () => goTo(idx, true) : undefined}
                >
                  <figure className={styles.card}>
                    <PastEventVisual
                      item={item}
                      failed={failedIds.has(item.id)}
                      onError={() => markFailed(item.id)}
                    />
                  </figure>
                </div>
              );
            })}
          </div>
        </div>

        {/* Mobile & Tablet native scroll-snap track */}
        <div
          ref={mobileTrackRef}
          className={styles.mobileTrack}
          onTouchStart={() => {
            clearResumeTimer();
            setIsPaused(true);
          }}
          onTouchEnd={pauseTemporarily}
          data-past-events-mobile-track
        >
          {items.map((item, idx) => (
            <div
              key={item.id}
              ref={(el) => {
                mobileSlideRefs.current[idx] = el;
              }}
              className={styles.mobileSlide}
              data-active={idx === activeIndex ? "true" : "false"}
              data-mobile-slide-index={idx}
            >
              <figure className={styles.card}>
                <PastEventVisual
                  item={item}
                  failed={failedIds.has(item.id)}
                  onError={() => markFailed(item.id)}
                />
              </figure>
            </div>
          ))}
        </div>

        {/* Minimal pill progress indicators */}
        <div className={styles.indicators} role="group" aria-label="Slide controls">
          {items.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              className={styles.indicator}
              aria-label={`Go to slide ${idx + 1}: ${item.edition}`}
              aria-current={idx === activeIndex ? "true" : undefined}
              onClick={() => goTo(idx, true)}
              data-past-events-dot={idx}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
