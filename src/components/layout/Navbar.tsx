"use client";

import { useEffect, useRef } from "react";
import {
  REGISTRATION_CLOSED_MESSAGE,
  REGISTRATION_CLOSED_NAV_LABEL,
  REGISTRATION_LOCKED_MESSAGE,
  REGISTRATION_LOCKED_NAV_LABEL,
} from "@/data/site";
import type { NavLinkItem } from "@/types/site";
import { useKeydown } from "@/hooks/useKeydown";
import { ArrowUpRightIcon } from "./Icons";
import { useScrollNavState, useSiteExperience } from "./SiteExperienceProvider";
import styles from "./Navbar.module.css";

interface NavbarProps {
  logoSrc: string;
  logoAlt: string;
  links: readonly NavLinkItem[];
  registerCta: NavLinkItem;
}

export function Navbar({ logoSrc, logoAlt, links, registerCta }: NavbarProps) {
  const {
    isMenuOpen,
    setIsMenuOpen,
    isPortraitPhone,
    isRegistrationLive,
    registrationWindowState,
    openRegistration,
  } = useSiteExperience();
  const isClosed = registrationWindowState === "closed";
  const lockedLabel = isClosed
    ? REGISTRATION_CLOSED_NAV_LABEL
    : REGISTRATION_LOCKED_NAV_LABEL;
  const lockedMessage = isClosed
    ? REGISTRATION_CLOSED_MESSAGE
    : REGISTRATION_LOCKED_MESSAGE;
  const { isNavSolid, isNavAway, activeSectionId } = useScrollNavState();

  const navRef = useRef<HTMLElement | null>(null);
  const burgerRef = useRef<HTMLButtonElement | null>(null);

  useKeydown(
    "Escape",
    () => {
      if (isMenuOpen) {
        setIsMenuOpen(false);
        burgerRef.current?.focus();
      }
    },
    isMenuOpen
  );

  useEffect(() => {
    if (!isMenuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && !target.closest("[data-main-nav]")) {
        setIsMenuOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [isMenuOpen, setIsMenuOpen]);

  const navClasses = [
    styles.nav,
    isNavSolid ? styles.solid : "",
    isNavAway ? styles.away : "",
    isMenuOpen && isPortraitPhone ? styles.menuopen : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <nav ref={navRef} className={navClasses} aria-label="Main" data-main-nav>
      <a href="#home">
        <img className={styles.logo} src={logoSrc} alt={logoAlt} decoding="async" />
      </a>
      <div
        className={`${styles.links} ${isMenuOpen ? styles.open : ""}`}
        id="menu"
        data-nav-menu
      >
        {links.map((item) => {
          const isCurrent = `#${activeSectionId}` === item.href;
          return (
            <a
              key={item.href}
              href={item.href}
              aria-current={isCurrent ? "true" : undefined}
            >
              {item.label}
            </a>
          );
        })}
      </div>
      <div className={styles.end}>
        <button
          type="button"
          className="btn"
          disabled={!isRegistrationLive}
          aria-disabled={!isRegistrationLive ? "true" : undefined}
          title={!isRegistrationLive ? lockedMessage : undefined}
          onClick={
            isRegistrationLive
              ? () => {
                  setIsMenuOpen(false);
                  openRegistration();
                }
              : undefined
          }
          data-open-registration
        >
          {isRegistrationLive ? (
            <>
              {registerCta.label} <ArrowUpRightIcon />
            </>
          ) : (
            lockedLabel
          )}
        </button>
        <button
          ref={burgerRef}
          className={styles.burger}
          type="button"
          aria-label="Menu"
          aria-controls="menu"
          aria-expanded={isMenuOpen}
          onClick={() => setIsMenuOpen(!isMenuOpen)}
        >
          <span />
          <span />
        </button>
      </div>
    </nav>
  );
}

