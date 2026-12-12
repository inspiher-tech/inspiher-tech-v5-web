"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CloseIcon } from "@/components/layout/Icons";
import { useSiteExperience } from "@/components/layout/SiteExperienceProvider";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import { useKeydown } from "@/hooks/useKeydown";
import type { LegalData, LegalTabId, PrivacyRichPart } from "@/types/site";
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
  const {
    activeLegalTab,
    lastLegalTab,
    openLegal,
    closeLegal,
    isReducedMotion,
  } = useSiteExperience();

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const creditsTabRef = useRef<HTMLButtonElement | null>(null);
  const privacyTabRef = useRef<HTMLButtonElement | null>(null);

  const [entered, setEntered] = useState(false);
  const [activeTocId, setActiveTocId] = useState("p1");

  const isOpen = activeLegalTab !== null;
  const renderedTab = activeLegalTab ?? lastLegalTab;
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

  const handleTabKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") {
        return;
      }
      if (document.activeElement?.getAttribute("role") !== "tab") {
        return;
      }
      const nextTab: LegalTabId =
        renderedTab === "credits" ? "privacy" : "credits";
      openLegal(nextTab);
      const nextBtn =
        nextTab === "credits" ? creditsTabRef.current : privacyTabRef.current;
      nextBtn?.focus();
    },
    [openLegal, renderedTab]
  );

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
    if (renderedTab !== "privacy") return;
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
  }, [renderedTab]);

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
      onKeyDown={handleTabKeyDown}
      onScroll={handleScroll}
    >
      <div className={styles.lpIn}>
        <header className={styles.lpHead}>
          <div className={styles.lpTabs} role="tablist" aria-label="Legal">
            <button
              ref={creditsTabRef}
              type="button"
              role="tab"
              id="tab-credits"
              aria-controls="pan-credits"
              aria-selected={renderedTab === "credits"}
              tabIndex={renderedTab === "credits" ? 0 : -1}
              onClick={() => openLegal("credits")}
            >
              Credits
            </button>
            <button
              ref={privacyTabRef}
              type="button"
              role="tab"
              id="tab-privacy"
              aria-controls="pan-privacy"
              aria-selected={renderedTab === "privacy"}
              tabIndex={renderedTab === "privacy" ? 0 : -1}
              onClick={() => openLegal("privacy")}
            >
              Privacy policy
            </button>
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

        <div
          className={styles.lpPan}
          id="pan-credits"
          role="tabpanel"
          aria-labelledby="tab-credits"
          hidden={renderedTab !== "credits"}
        >
          <h2 className={styles.lpTitle} id="lp-t">
            {data.creditsTitleLead} <em>{data.creditsTitleEm}</em>
          </h2>
          <section className={styles.lpSec}>
            <h3>{data.creditsSectionLabel}</h3>
            <dl className={styles.lpList}>
              {data.creditsEntries.map((entry) => (
                <div key={entry.term}>
                  <dt>{entry.term}</dt>
                  <dd>{entry.detail}</dd>
                </div>
              ))}
            </dl>
          </section>
          <p className={styles.lpFoot}>
            {data.creditsFooterPrefix}
            <button
              type="button"
              className={styles.lpLink}
              onClick={() => openLegal("privacy")}
            >
              {data.creditsFooterLinkLabel}
            </button>
            {data.creditsFooterSuffix}
          </p>
        </div>

        <div
          className={styles.lpPan}
          id="pan-privacy"
          role="tabpanel"
          aria-labelledby="tab-privacy"
          hidden={renderedTab !== "privacy"}
        >
          <h2 className={styles.lpTitle}>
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
