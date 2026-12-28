"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  const [entered, setEntered] = useState(false);
  const [activeTocId, setActiveTocId] = useState("p1");

  const isOpen = activeLegalTab !== null;
  const isVisible = isOpen && entered;
  const isHidden = !isOpen && !entered;

  useFocusTrap(dialogRef, isOpen);
  useKeydown("Escape", () => closeLegal(), isOpen);

  useEffect(() => {
    if (isOpen) {
      if (dialogRef.current) {
        dialogRef.current.scrollTop = 0;
      }
      const raf = window.requestAnimationFrame(() => {
        setEntered(true);
        closeBtnRef.current?.focus({ preventScroll: true });
      });
      return () => window.cancelAnimationFrame(raf);
    }

    const delay = isReducedMotion ? 0 : 620;
    const timer = window.setTimeout(() => {
      setEntered(false);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [isOpen, activeLegalTab, isReducedMotion]);

  const scrollToSection = useCallback(
    (sectionId: string) => {
      const dialog = dialogRef.current;
      if (!dialog) return;
      const target = dialog.querySelector<HTMLElement>(`#${sectionId}`);
      if (!target) return;
      dialog.scrollTo({
        top: target.getBoundingClientRect().top + dialog.scrollTop - 16,
        behavior: isReducedMotion ? "auto" : "smooth",
      });
    },
    [isReducedMotion]
  );

  const handleScroll = useCallback(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    let currentId = "p1";
    const sections = dialog.querySelectorAll<HTMLElement>("[data-privacy-sec]");
    sections.forEach((section) => {
      if (section.getBoundingClientRect().top < window.innerHeight * 0.35) {
        currentId = section.id;
      }
    });
    setActiveTocId(currentId);
  }, []);

  return (
    <div
      ref={dialogRef}
      className={`${styles.legalpage} ${isVisible ? styles.on : ""}`}
      id="legal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lp-t"
      hidden={isHidden}
      tabIndex={-1}
      onScroll={handleScroll}
    >
      <div className={styles.lpIn}>
        <header className={styles.lpHead}>
          <div className={styles.lpTabs}>
            <span
              style={{
                font: "600 0.78rem / 1 var(--mono)",
                letterSpacing: "0.14em",
                textTransform: "uppercase",
                color: "var(--orchid)",
              }}
            >
              Privacy policy
            </span>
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
  );
}
