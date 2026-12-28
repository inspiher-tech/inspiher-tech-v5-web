"use client";

import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import { CloseIcon } from "@/components/layout/Icons";
import { useSiteExperience } from "@/components/layout/SiteExperienceProvider";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import { useKeydown } from "@/hooks/useKeydown";
import type { LegalData, PrivacyRichPart } from "@/types/site";
import styles from "./LegalOverlay.module.css";

interface LegalOverlayProps {
  data: LegalData;
}

function renderRichParts(parts: readonly PrivacyRichPart[]) {
  return parts.map((part, idx) => {
    if (part.href) {
      return (
        <a key={idx} href={part.href}>
          {part.text}
        </a>
      );
    }
    if (part.bold) {
      return <b key={idx}>{part.text}</b>;
    }
    return <span key={idx}>{part.text}</span>;
  });
}

export function LegalOverlay({ data }: LegalOverlayProps) {
  const { activeLegalTab, closeLegal, isReducedMotion } = useSiteExperience();

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const scrollRafRef = useRef<number>(0);
  const activeTocIdRef = useRef("p1");

  const [isRendered, setIsRendered] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const [activeTocId, setActiveTocId] = useState("p1");

  const isOpen = activeLegalTab !== null;

  useFocusTrap(dialogRef, isOpen);
  useKeydown("Escape", () => closeLegal(), isOpen);

  useEffect(() => {
    if (isOpen) {
      const mountRaf = window.requestAnimationFrame(() => {
        setIsRendered(true);
      });
      return () => {
        window.cancelAnimationFrame(mountRaf);
      };
    }

    const closeRaf = window.requestAnimationFrame(() => {
      setIsVisible(false);
    });
    const delay = isReducedMotion ? 0 : 520;
    const timer = window.setTimeout(() => {
      setIsRendered(false);
    }, delay);

    return () => {
      window.cancelAnimationFrame(closeRaf);
      window.clearTimeout(timer);
    };
  }, [isOpen, isReducedMotion]);

  useEffect(() => {
    if (!isOpen || !isRendered) return;

    if (scrollBodyRef.current) {
      scrollBodyRef.current.scrollTop = 0;
    }
    activeTocIdRef.current = "p1";

    // Flush off-bottom closed transform before toggling .on in the next frame
    void sheetRef.current?.getBoundingClientRect();

    const rafId = window.requestAnimationFrame(() => {
      setActiveTocId("p1");
      setIsVisible(true);
      closeBtnRef.current?.focus({ preventScroll: true });
    });

    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [isOpen, isRendered]);

  useEffect(() => {
    return () => {
      if (scrollRafRef.current) {
        window.cancelAnimationFrame(scrollRafRef.current);
      }
    };
  }, []);

  const handleBackdropClick = useCallback(
    (event: MouseEvent<HTMLDivElement>) => {
      if (event.target === dialogRef.current) {
        closeLegal();
      }
    },
    [closeLegal]
  );

  const scrollToSection = useCallback(
    (sectionId: string) => {
      const scroller = scrollBodyRef.current;
      if (!scroller) return;
      const target = scroller.querySelector<HTMLElement>(`#${sectionId}`);
      if (!target) return;
      const headerH = 24;
      const targetTop =
        target.getBoundingClientRect().top -
        scroller.getBoundingClientRect().top +
        scroller.scrollTop -
        headerH;
      scroller.scrollTo({
        top: Math.max(0, targetTop),
        behavior: isReducedMotion ? "auto" : "smooth",
      });
    },
    [isReducedMotion]
  );

  const handleScroll = useCallback(() => {
    if (scrollRafRef.current) return;
    scrollRafRef.current = window.requestAnimationFrame(() => {
      scrollRafRef.current = 0;
      const scroller = scrollBodyRef.current;
      if (!scroller) return;

      const scrollerTop = scroller.getBoundingClientRect().top;
      const threshold = scrollerTop + Math.min(200, scroller.clientHeight * 0.34);

      let currentId = "p1";
      const sections = scroller.querySelectorAll<HTMLElement>("[data-privacy-sec]");
      sections.forEach((section) => {
        if (section.getBoundingClientRect().top <= threshold) {
          currentId = section.id;
        }
      });

      if (currentId !== activeTocIdRef.current) {
        activeTocIdRef.current = currentId;
        setActiveTocId(currentId);
      }
    });
  }, []);

  return (
    <div
      ref={dialogRef}
      className={`${styles.legalpage} ${isVisible ? styles.on : ""}`}
      id="legal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lp-t"
      hidden={!isRendered}
      tabIndex={-1}
      data-lenis-prevent=""
      data-lenis-prevent-wheel=""
      data-lenis-prevent-touch=""
      onClick={handleBackdropClick}
    >
      <div
        ref={sheetRef}
        className={styles.lpSheet}
        data-lenis-prevent=""
        data-lenis-prevent-wheel=""
        data-lenis-prevent-touch=""
      >
        <div className={styles.lpTopBar}>
          <div className={styles.sheetHandle} aria-hidden="true" />
          <header className={styles.lpHead}>
            <div className={styles.lpTabs}>
              <span className={styles.lpBadge}>Privacy policy</span>
            </div>
            <button
              ref={closeBtnRef}
              type="button"
              className={styles.lpX}
              aria-label="Close"
              onClick={() => closeLegal()}
            >
              <CloseIcon />
            </button>
          </header>
        </div>

        <div
          ref={scrollBodyRef}
          className={styles.lpScrollBody}
          data-lenis-prevent=""
          data-lenis-prevent-wheel=""
          data-lenis-prevent-touch=""
          onScroll={handleScroll}
        >
          <div className={styles.lpIn}>
          <div className={styles.lpPan} id="pan-privacy">
            <h2 className={styles.lpTitle} id="lp-t">
              {data.privacyTitleLead} <em>{data.privacyTitleEm}</em>
            </h2>
            <p className={styles.lpMeta}>{data.privacyMeta}</p>
            <div className={styles.lpGlance}>
              {data.privacyGlance.map((item) => (
                <div key={item.label}>
                  <b>{item.label}</b>
                  <span>{item.text}</span>
                </div>
              ))}
            </div>
            <div className={styles.lpCols}>
              <nav className={styles.lpToc} aria-label="Privacy policy sections">
                <ol>
                  {data.privacySections.map((sec) => (
                    <li key={sec.id}>
                      <button
                        type="button"
                        className={activeTocId === sec.id ? styles.tocOn : ""}
                        onClick={() => scrollToSection(sec.id)}
                      >
                        {sec.title}
                      </button>
                    </li>
                  ))}
                </ol>
              </nav>
              <div className={styles.lpDoc}>
                {data.privacySections.map((sec) => (
                  <section key={sec.id} id={sec.id} data-privacy-sec>
                    <h3>
                      <i>{sec.number}</i>
                      {sec.title}
                    </h3>
                    {sec.blocks.map((block, bIdx) =>
                      block.kind === "p" ? (
                        <p key={bIdx}>{renderRichParts(block.paragraph.parts)}</p>
                      ) : (
                        <ul key={bIdx}>
                          {block.items.map((item, iIdx) => (
                            <li key={iIdx}>
                              {item.leadBold ? <b>{item.leadBold}</b> : null}
                              {renderRichParts(item.parts)}
                            </li>
                          ))}
                        </ul>
                      )
                    )}
                  </section>
                ))}
              </div>
            </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
