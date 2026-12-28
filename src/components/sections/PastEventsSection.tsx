"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { ChevronLeftIcon, ChevronRightIcon } from "@/components/layout/Icons";
import type { PastEventsMeta, ResolvedPastEventItem } from "@/data/pastEvents";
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
      <img
        className={styles.cardMedia}
        src={item.resolvedSrc}
        alt={item.alt}
        loading="lazy"
        decoding="async"
        draggable={false}
        onError={onError}
      />
    );
  }

  return (
    <div className={styles.placeholder} aria-label={item.alt}>
      <span className={styles.watermark} aria-hidden="true">
        {item.shortEdition}
      </span>
      <span className={styles.slotMeta}>
        Archive Slot · {item.year}
      </span>
    </div>
  );
}

export function PastEventsSection({ meta, items }: PastEventsSectionProps) {
  const total = items.length;
  const [activeIndex, setActiveIndex] = useState(0);
  const [failedIds, setFailedIds] = useState<ReadonlySet<string>>(() => new Set());
  const mobileTrackRef = useRef<HTMLDivElement | null>(null);
  const mobileSlideRefs = useRef<Array<HTMLDivElement | null>>([]);
  const dragStartXRef = useRef<number | null>(null);
  const dragDeltaXRef = useRef(0);
  const scrollRafRef = useRef(0);

  const markFailed = useCallback((id: string) => {
    setFailedIds((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  }, []);

  const goTo = useCallback(
    (nextIndex: number) => {
      if (total === 0) return;
      const wrapped = ((nextIndex % total) + total) % total;
      setActiveIndex(wrapped);

      const track = mobileTrackRef.current;
      const slide = mobileSlideRefs.current[wrapped];
      if (track && slide && window.innerWidth < 1024) {
        const targetLeft =
          slide.offsetLeft - (track.clientWidth - slide.offsetWidth) / 2;
        track.scrollTo({
          left: Math.max(0, targetLeft),
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "auto"
            : "smooth",
        });
      }
    },
    [total]
  );

  const goPrev = useCallback(() => goTo(activeIndex - 1), [activeIndex, goTo]);
  const goNext = useCallback(() => goTo(activeIndex + 1), [activeIndex, goTo]);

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
    },
    []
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
    }
  }, [goNext, goPrev]);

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

  if (total === 0) return null;

  return (
    <section
      className={styles.section}
      id={meta.id}
      aria-labelledby="past-events-heading"
    >
      <div className="wrap">
        <header className={styles.header}>
          <span className={styles.eyebrow}>
            <span className={styles.eyebrowDot} aria-hidden="true" />
            {meta.eyebrow}
          </span>
          <h2 id="past-events-heading" className={styles.heading}>
            {meta.titleLead} <em>{meta.titleEm}</em>
          </h2>
          <p className={styles.subtitle}>{meta.subtitle}</p>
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
        {/* Desktop 3-card interactive stage */}
        <div className={styles.desktopStageWrap}>
          <button
            type="button"
            className={`${styles.arrowBtn} ${styles.arrowPrev}`}
            onClick={goPrev}
            aria-label="Previous past event"
            data-past-events-prev
          >
            <ChevronLeftIcon />
          </button>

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
              const isCenter = pos === "center";
              return (
                <div
                  key={item.id}
                  className={styles.desktopSlide}
                  data-pos={pos}
                  data-slide-index={idx}
                  aria-hidden={pos === "hidden-left" || pos === "hidden-right"}
                  onClick={isSide ? () => goTo(idx) : undefined}
                >
                  <figure
                    className={styles.card}
                    tabIndex={isCenter ? 0 : isSide ? 0 : -1}
                    onKeyDown={
                      isSide
                        ? (e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              goTo(idx);
                            }
                          }
                        : undefined
                    }
                  >
                    <PastEventVisual
                      item={item}
                      failed={failedIds.has(item.id)}
                      onError={() => markFailed(item.id)}
                    />
                    <figcaption className={styles.badge}>
                      <span className={styles.badgeEdition}>
                        {item.edition} · {item.year}
                      </span>
                      <span className={styles.badgeCaption}>{item.caption}</span>
                    </figcaption>
                  </figure>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            className={`${styles.arrowBtn} ${styles.arrowNext}`}
            onClick={goNext}
            aria-label="Next past event"
            data-past-events-next
          >
            <ChevronRightIcon />
          </button>
        </div>

        {/* Mobile & Tablet native scroll-snap track */}
        <div
          ref={mobileTrackRef}
          className={styles.mobileTrack}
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
                <figcaption className={styles.badge}>
                  <span className={styles.badgeEdition}>
                    {item.edition} · {item.year}
                  </span>
                  <span className={styles.badgeCaption}>{item.caption}</span>
                </figcaption>
              </figure>
            </div>
          ))}
        </div>

        {/* Indicator bars */}
        <div className={styles.indicators} role="group" aria-label="Slide controls">
          {items.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              className={styles.indicator}
              aria-label={`Go to slide ${idx + 1}: ${item.edition} ${item.caption}`}
              aria-current={idx === activeIndex ? "true" : undefined}
              onClick={() => goTo(idx)}
              data-past-events-dot={idx}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

