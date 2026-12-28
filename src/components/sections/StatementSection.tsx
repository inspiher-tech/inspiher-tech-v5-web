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
  const paragraphRef = useRef<HTMLParagraphElement | null>(null);
  const fullLabel = `${data.leadText} ${data.highlightText}`.trim();

  const lead = splitStatementTokens(data.leadText, false, "lead", 0);
  const highlight = splitStatementTokens(
    data.highlightText,
    true,
    "hl",
    lead.nextIndex
  );

  useEffect(() => {
    const pEl = paragraphRef.current;
    if (!pEl) return;

    const mobileQuery = window.matchMedia(TOUCH_OR_MOBILE_QUERY);
    const reducedMotion = window.matchMedia(REDUCED_MOTION_QUERY).matches;
    if (!mobileQuery.matches || reducedMotion) {
      delete pEl.dataset.mobileReveal;
      return;
    }

    if (pEl.getBoundingClientRect().top < window.innerHeight * 0.65) {
      pEl.dataset.mobileReveal = "visible";
      return;
    }

    pEl.dataset.mobileReveal = "pending";

    if (typeof IntersectionObserver === "undefined") {
      pEl.dataset.mobileReveal = "visible";
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (
          entry.isIntersecting ||
          entry.boundingClientRect.top < window.innerHeight * 0.65
        ) {
          pEl.dataset.mobileReveal = "visible";
          observer.disconnect();
        }
      },
      { threshold: [0.25, 0.45], rootMargin: "0px 0px -84px 0px" }
    );
    observer.observe(pEl);

    return () => {
      observer.disconnect();
      delete pEl.dataset.mobileReveal;
    };
  }, []);

  return (
    <section className={styles.statement} aria-label={data.ariaLabel}>
      <div className="wrap">
        <p ref={paragraphRef} aria-label={fullLabel} data-statement-p>
          {lead.nodes} {highlight.nodes}
        </p>
      </div>
    </section>
  );
}
