"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { HERO_DATA } from "@/data/hero";
import {
  COMPACT_NAV_QUERY,
  PORTRAIT_PHONE_QUERY,
  REDUCED_MOTION_QUERY,
  WIDE_JOURNEY_QUERY,
  useMediaQuery,
} from "@/hooks/useMediaQuery";
import { useScrollChoreography } from "@/hooks/useScrollChoreography";
import { useScrollProgress } from "@/hooks/useScrollProgress";
import { useSpotlight } from "@/hooks/useSpotlight";
import { useStackedCards } from "@/hooks/useStackedCards";
import {
  useWelcomeAudio,
  type WelcomeAudioControls,
} from "@/hooks/useWelcomeAudio";
import type { LegalTabId } from "@/types/site";

interface SiteExperienceContextValue {
  readonly isWideJourney: boolean;
  readonly isPortraitPhone: boolean;
  readonly isReducedMotion: boolean;
  readonly isReady: boolean;
  readonly onPreloaderStart: () => void;
  readonly isMenuOpen: boolean;
  readonly setIsMenuOpen: (open: boolean) => void;
  readonly isNavSolid: boolean;
  readonly isNavAway: boolean;
  readonly showTabBar: boolean;
  readonly progressRatio: number;
  readonly activeSectionId: string;
  readonly activeLegalTab: LegalTabId | null;
  readonly lastLegalTab: LegalTabId;
  readonly openLegal: (tab: LegalTabId, push?: boolean) => void;
  readonly closeLegal: (push?: boolean) => void;
  readonly isRegistrationOpen: boolean;
  readonly openRegistration: () => void;
  readonly closeRegistration: () => void;
  readonly isOverlayBlockingContent: boolean;
  readonly isOverlayBlockingNav: boolean;
  readonly welcomeAudio: WelcomeAudioControls;
  readonly refreshTriggers: () => void;
}

const SiteExperienceContext = createContext<SiteExperienceContextValue | null>(
  null
);

export function useSiteExperience(): SiteExperienceContextValue {
  const ctx = useContext(SiteExperienceContext);
  if (!ctx) {
    throw new Error(
      "useSiteExperience must be used inside SiteExperienceProvider"
    );
  }
  return ctx;
}

export function SiteExperienceProvider({ children }: { children: ReactNode }) {
  const isWideJourney = useMediaQuery(WIDE_JOURNEY_QUERY);
  const isPortraitPhone = useMediaQuery(PORTRAIT_PHONE_QUERY);
  const isCompactNav = useMediaQuery(COMPACT_NAV_QUERY);
  const isReducedMotion = useMediaQuery(REDUCED_MOTION_QUERY);

  const [isReady, setIsReady] = useState(false);
  const [menuOpenState, setMenuOpenState] = useState(false);
  const [isRegistrationOpen, setIsRegistrationOpen] = useState(false);
  const [activeLegalTab, setActiveLegalTab] = useState<LegalTabId | null>(null);
  const [lastLegalTab, setLastLegalTab] = useState<LegalTabId>("credits");
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const activeLegalTabRef = useRef<LegalTabId | null>(null);
  const isRegistrationOpenRef = useRef(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const getAudioElement = useCallback(() => audioRef.current, []);

  const isMenuOpen = menuOpenState && (isPortraitPhone || isCompactNav);

  useEffect(() => {
    activeLegalTabRef.current = activeLegalTab;
  }, [activeLegalTab]);

  useEffect(() => {
    isRegistrationOpenRef.current = isRegistrationOpen;
  }, [isRegistrationOpen]);

  const { startIntro, stopLenis, startLenis, scrollToHash, refreshTriggers } =
    useScrollChoreography();
  const scrollProgress = useScrollProgress(isMenuOpen);
  const welcomeAudio = useWelcomeAudio(HERO_DATA.speech, getAudioElement);

  useStackedCards();
  useSpotlight();

  // Sync html.journey class on media changes
  useEffect(() => {
    document.documentElement.classList.toggle("journey", isWideJourney);
    refreshTriggers();
  }, [isWideJourney, refreshTriggers]);

  const setIsMenuOpen = useCallback((open: boolean) => {
    setMenuOpenState(open);
  }, []);

  // Lock page scroll & Lenis when mobile drawer, legal overlay, or registration modal is open
  const isMobileMenuBlocking = isMenuOpen && isPortraitPhone;
  const isLegalOpen = activeLegalTab !== null;
  const shouldLockDocumentScroll =
    isMobileMenuBlocking || isLegalOpen || isRegistrationOpen;

  useEffect(() => {
    const htmlEl = document.documentElement;
    const bodyEl = document.body;

    if (shouldLockDocumentScroll) {
      const scrollbarGap = Math.max(0, window.innerWidth - htmlEl.clientWidth);
      htmlEl.style.overflow = "hidden";
      bodyEl.style.overflow = "hidden";
      bodyEl.style.paddingRight = scrollbarGap > 0 ? `${scrollbarGap}px` : "";
      stopLenis();
    } else {
      htmlEl.style.overflow = "";
      bodyEl.style.overflow = "";
      bodyEl.style.paddingRight = "";
      startLenis();
    }

    return () => {
      htmlEl.style.overflow = "";
      bodyEl.style.overflow = "";
      bodyEl.style.paddingRight = "";
    };
  }, [shouldLockDocumentScroll, stopLenis, startLenis]);

  const openRegistration = useCallback(() => {
    if (!isRegistrationOpenRef.current) {
      previousFocusRef.current = document.activeElement as HTMLElement | null;
    }
    setMenuOpenState(false);
    setActiveLegalTab(null);
    setIsRegistrationOpen(true);
  }, []);

  const closeRegistration = useCallback(() => {
    if (!isRegistrationOpenRef.current) {
      return;
    }
    setIsRegistrationOpen(false);
    const prev = previousFocusRef.current;
    if (prev && typeof prev.focus === "function") {
      prev.focus({ preventScroll: true });
    }
  }, []);

  const openLegal = useCallback((tab: LegalTabId, push = true) => {
    const alreadyOpen = activeLegalTabRef.current !== null;
    if (!alreadyOpen) {
      previousFocusRef.current = document.activeElement as HTMLElement | null;
    }
    setLastLegalTab(tab);
    setActiveLegalTab(tab);
    if (push && window.location.hash !== `#${tab}`) {
      if (alreadyOpen) {
        window.history.replaceState(null, "", `#${tab}`);
      } else {
        window.history.pushState(null, "", `#${tab}`);
      }
    }
  }, []);

  const closeLegal = useCallback((push = true) => {
    if (activeLegalTabRef.current === null) {
      return;
    }
    setActiveLegalTab(null);
    if (push && /^#(credits|privacy)$/.test(window.location.hash)) {
      window.history.back();
    }
    const prev = previousFocusRef.current;
    if (prev && typeof prev.focus === "function") {
      prev.focus({ preventScroll: true });
    }
  }, []);

  // Hash anchor interception + legal route popstate/initial hash
  useEffect(() => {
    const onDocumentClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      const anchor = target?.closest<HTMLAnchorElement>('a[href^="#"]');
      if (!anchor) {
        return;
      }

      const hash = anchor.getAttribute("href");
      if (!hash) {
        return;
      }

      if (hash === "#credits" || hash === "#privacy") {
        event.preventDefault();
        event.stopImmediatePropagation();
        setMenuOpenState(false);
        openLegal(hash.slice(1) as LegalTabId);
        return;
      }

      const section = document.getElementById(hash.slice(1));
      if (!section) {
        return;
      }

      setMenuOpenState(false);
      if (!window.matchMedia(REDUCED_MOTION_QUERY).matches) {
        event.preventDefault();
        scrollToHash(hash);
      }
    };

    const onPopState = () => {
      const match = window.location.hash.match(/^#(credits|privacy)$/);
      if (match) {
        openLegal(match[1] as LegalTabId, false);
      } else {
        closeLegal(false);
      }
    };

    document.addEventListener("click", onDocumentClick, true);
    window.addEventListener("popstate", onPopState);

    let initialTimer: number | null = null;
    const initialMatch = window.location.hash.match(/^#(credits|privacy)$/);
    if (initialMatch) {
      initialTimer = window.setTimeout(
        () => openLegal(initialMatch[1] as LegalTabId, false),
        600
      );
    }

    return () => {
      document.removeEventListener("click", onDocumentClick, true);
      window.removeEventListener("popstate", onPopState);
      if (initialTimer !== null) {
        window.clearTimeout(initialTimer);
      }
    };
  }, [openLegal, closeLegal, scrollToHash]);

  const onPreloaderStart = useCallback(() => {
    setIsReady(true);
    startIntro();
  }, [startIntro]);

  return (
    <SiteExperienceContext.Provider
      value={{
        isWideJourney,
        isPortraitPhone,
        isReducedMotion,
        isReady,
        onPreloaderStart,
        isMenuOpen,
        setIsMenuOpen,
        isNavSolid: scrollProgress.isNavSolid,
        isNavAway: scrollProgress.isNavAway,
        showTabBar: scrollProgress.showTabBar,
        progressRatio: scrollProgress.progressRatio,
        activeSectionId: scrollProgress.activeSectionId,
        activeLegalTab,
        lastLegalTab,
        openLegal,
        closeLegal,
        isRegistrationOpen,
        openRegistration,
        closeRegistration,
        isOverlayBlockingContent:
          isMobileMenuBlocking || isLegalOpen || isRegistrationOpen,
        isOverlayBlockingNav:
          isMobileMenuBlocking || isLegalOpen || isRegistrationOpen,
        welcomeAudio,
        refreshTriggers,
      }}
    >
      {children}
      <audio
        ref={audioRef}
        id="voice"
        preload="metadata"
        src={HERO_DATA.welcomeAudioSrc}
      />
    </SiteExperienceContext.Provider>
  );
}
