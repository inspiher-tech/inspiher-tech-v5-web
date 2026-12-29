"use client";

import { Fragment, useEffect, useRef, type CSSProperties } from "react";
import { REDUCED_MOTION_QUERY, TOUCH_OR_MOBILE_QUERY } from "@/hooks/useMediaQuery";
import type { StatementData } from "@/types/site";
import styles from "./StatementSection.module.css";

interface StatementSectionProps {
  data: StatementData;
}

function splitStatementTokens(
  text: string,
  highlight: boolean,
  prefix: string,
  startIndex: number
): { nodes: React.ReactNode[]; nextIndex: number } {
  let wordIdx = startIndex;
  const nodes = text.split(/(\s+)/).map((token, idx) => {
    if (!token.trim()) {
      return <Fragment key={`${prefix}-sp-${idx}`}>{token}</Fragment>;
    }
    const wi = wordIdx;
    wordIdx += 1;
    return (
      <span
        key={`${prefix}-w-${idx}`}
        className={`${styles.s} ${highlight ? styles.hl : ""}`}
        style={{ "--wi": wi } as CSSProperties}
        aria-hidden="true"
        data-statement-word
      >
        {token}
      </span>
    );
  });
  return { nodes, nextIndex: wordIdx };
}

export function StatementSection({ data }: StatementSectionProps) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const paragraphRef = useRef<HTMLParagraphElement | null>(null);
  const fullLabel = `${data.leadText} ${data.highlightText}`.trim();

  const lead = splitStatementTokens(data.leadText, false, "lead", 0);
  const highlight = splitStatementTokens(
    data.highlightText,
    true,
    "hl",
    lead.nextIndex
  );
  const totalWords = highlight.nextIndex;

  useEffect(() => {
    const sectionEl = sectionRef.current;
    const pEl = paragraphRef.current;
    if (!sectionEl || !pEl) return;

    const mobileQuery = window.matchMedia(TOUCH_OR_MOBILE_QUERY);
    const hiddenMobileQuery = window.matchMedia("(max-width: 768px)");
    const reducedMotion = window.matchMedia(REDUCED_MOTION_QUERY).matches;
    if (!mobileQuery.matches || hiddenMobileQuery.matches || reducedMotion) {
      delete pEl.dataset.scrollReveal;
      pEl.style.removeProperty("--p");
      return;
    }

    pEl.dataset.scrollReveal = "active";

    let docTop = 0;
    let height = 0;
    let vh = window.innerHeight;
    let lastW = window.innerWidth;
    let lastH = window.innerHeight;
    let lastPainted = -1;
    let rafId = 0;
    let resizeTimer = 0;
    let listeningScroll = false;
    let disposed = false;

    const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
    const smoothstep = (t: number) => t * t * (3 - 2 * t);

    const paint = () => {
      rafId = 0;
      const startY = docTop - vh * 0.88;
      const endY = docTop + height - vh * 0.56;
      const span = Math.max(120, endY - startY);
      const raw = clamp01((window.scrollY - startY) / span);
      const eased = raw * 0.5 + smoothstep(raw) * 0.5;
      const rounded = Math.round(eased * 10000) / 10000;
      if (rounded !== lastPainted) {
        lastPainted = rounded;
        pEl.style.setProperty("--p", String(rounded));
      }
    };

    const schedulePaint = () => {
      if (rafId !== 0 || disposed) return;
      rafId = window.requestAnimationFrame(paint);
    };

    const measure = () => {
      if (disposed) return;
      const rect = pEl.getBoundingClientRect();
      docTop = rect.top + window.scrollY;
      height = rect.height;
      vh = window.innerHeight;
      lastW = window.innerWidth;
      lastH = window.innerHeight;
      schedulePaint();
    };

    const attachScroll = () => {
      if (listeningScroll) return;
      listeningScroll = true;
      window.addEventListener("scroll", schedulePaint, { passive: true });
    };

    const detachScroll = () => {
      if (!listeningScroll) return;
      listeningScroll = false;
      window.removeEventListener("scroll", schedulePaint);
    };

    const onResize = () => {
      const nextW = window.innerWidth;
      const nextH = window.innerHeight;
      const widthDelta = Math.abs(nextW - lastW);
      const heightDelta = Math.abs(nextH - lastH);
      if (widthDelta < 2 && heightDelta < 120) return;
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(measure, 120);
    };

    measure();
    window.addEventListener("resize", onResize, { passive: true });

    const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
    if (fonts && typeof fonts.ready?.then === "function") {
      fonts.ready.then(() => {
        if (!disposed) measure();
      });
    }

    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          if (entry.isIntersecting) {
            attachScroll();
            schedulePaint();
          } else {
            detachScroll();
            schedulePaint();
          }
        },
        { rootMargin: "220px 0px" }
      );
      observer.observe(sectionEl);
    } else {
      attachScroll();
    }

    return () => {
      disposed = true;
      observer?.disconnect();
      detachScroll();
      window.removeEventListener("resize", onResize);
      window.clearTimeout(resizeTimer);
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      delete pEl.dataset.scrollReveal;
      pEl.style.removeProperty("--p");
    };
  }, []);

  return (
    <section
      ref={sectionRef}
      className={styles.statement}
      aria-label={data.ariaLabel}
    >
      <div className="wrap">
        <p
          ref={paragraphRef}
          aria-label={fullLabel}
          style={{ "--wc": totalWords } as CSSProperties}
          data-statement-p
        >
          {lead.nodes}{" "}
          <span className={styles.hlLine}>{highlight.nodes}</span>
        </p>
      </div>
    </section>
  );
}
