"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useSiteExperience } from "@/components/layout/SiteExperienceProvider";
import { FAQ_EMPHASIS_RULES } from "@/data/faq";
import type { FaqItem } from "@/types/site";
import { RichText } from "./RichText";
import styles from "./FaqSection.module.css";

interface FaqAccordionProps {
  items: readonly FaqItem[];
}

const TRANSITION_SETTLE_MS = 460;

export function FaqAccordion({ items }: FaqAccordionProps) {
  const baseId = useId();
  const refreshTimerRef = useRef<number | null>(null);
  const { refreshTriggers } = useSiteExperience();

  const [openStates, setOpenStates] = useState<boolean[]>(() =>
    items.map((item) => Boolean(item.defaultOpen))
  );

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
      setOpenStates((prev) =>
        prev.map((isOpen, idx) => (idx === index ? !isOpen : isOpen))
      );
      scheduleRefresh();
    },
    [scheduleRefresh]
  );

  useEffect(() => {
    return () => {
      if (refreshTimerRef.current !== null) {
        window.clearTimeout(refreshTimerRef.current);
        refreshTimerRef.current = null;
      }
    };
  }, []);

  return (
    <div className={styles.list}>
      {items.map((item, index) => {
        const isOpen = openStates[index] ?? false;
        const triggerId = `${baseId}-trigger-${index}`;
        const panelId = `${baseId}-panel-${index}`;

        return (
          <div
            key={item.question}
            className={styles.item}
            data-open={isOpen ? "true" : "false"}
            data-faq-item
            data-rise
          >
            <h3 className={styles.questionHeading}>
              <button
                type="button"
                id={triggerId}
                className={styles.trigger}
                aria-expanded={isOpen}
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
              aria-hidden={!isOpen}
              className={styles.panel}
            >
              <div className={styles.panelInner}>
                <div className={styles.panelContent}>
                  {item.answerLines ? (
                    <ul className={styles.answerLines}>
                      {item.answerLines.map((line) => (
                        <li key={line}>
                          <RichText text={line} rules={FAQ_EMPHASIS_RULES} />
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p>
                      <RichText text={item.answer ?? ""} rules={FAQ_EMPHASIS_RULES} />
                    </p>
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
