"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { HERO_DATA } from "@/data/hero";
import {
  REGISTRATION_CLOSE_AT_MS,
  REGISTRATION_OPEN,
  REGISTRATION_OPEN_AT_MS,
  getRegistrationWindowStateAt,
  type RegistrationWindowState,
} from "@/data/site";
import {
  COMPACT_NAV_QUERY,
  PORTRAIT_PHONE_QUERY,
  REDUCED_MOTION_QUERY,
  TOUCH_OR_MOBILE_QUERY,
  WIDE_JOURNEY_QUERY,
  useMediaQuery,
} from "@/hooks/useMediaQuery";
import { useServerClock } from "@/hooks/useServerNow";
import {
  detectInitialGraphicsTier,
  readStoredGraphicsPreference,
  resolveEffectiveGraphicsTier,
  writeStoredGraphicsPreference,
  type GraphicsDowngradeReason,
  type GraphicsPreference,
  type GraphicsTier,
} from "@/lib/graphicsCapability";
import { getServerNowMs } from "@/lib/serverClock";
import { useScrollChoreography } from "@/hooks/useScrollChoreography";
import {
  useScrollProgress,
  type ScrollProgressState,
} from "@/hooks/useScrollProgress";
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
  readonly graphicsTier: GraphicsTier;
  readonly graphicsPreference: GraphicsPreference;
  readonly setGraphicsPreference: (pref: GraphicsPreference) => void;
  readonly reportRuntimeDowngrade: (reason: GraphicsDowngradeReason) => void;
  readonly isReady: boolean;
  readonly onPreloaderStart: () => void;
  readonly isMenuOpen: boolean;
  readonly setIsMenuOpen: (open: boolean) => void;
  readonly activeLegalTab: LegalTabId | null;
  readonly lastLegalTab: LegalTabId;
  readonly openLegal: (tab: LegalTabId, push?: boolean) => void;
  readonly closeLegal: (push?: boolean) => void;
  readonly isRegistrationOpen: boolean;
  readonly isRegistrationLive: boolean;
  readonly registrationWindowState: RegistrationWindowState;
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

const ScrollNavContext = createContext<ScrollProgressState | null>(null);

export function useSiteExperience(): SiteExperienceContextValue {
  const ctx = useContext(SiteExperienceContext);
  if (!ctx) {
    throw new Error(
      "useSiteExperience must be used inside SiteExperienceProvider"
    );
  }
  return ctx;
}

export function useScrollNavState(): ScrollProgressState {
  const ctx = useContext(ScrollNavContext);
  if (!ctx) {
    throw new Error(
      "useScrollNavState must be used inside SiteExperienceProvider"
    );
  }
  return ctx;
}

function ScrollNavProvider({
  isMenuOpen,
  children,
}: {
  isMenuOpen: boolean;
  children: ReactNode;
}) {
  const scrollProgress = useScrollProgress(isMenuOpen);
  const value = useMemo<ScrollProgressState>(
    () => ({
      isNavSolid: scrollProgress.isNavSolid,
      isNavAway: scrollProgress.isNavAway,
      showTabBar: scrollProgress.showTabBar,
      progressRatio: scrollProgress.progressRatio,
      activeSectionId: scrollProgress.activeSectionId,
    }),
    [
      scrollProgress.isNavSolid,
      scrollProgress.isNavAway,
      scrollProgress.showTabBar,
      scrollProgress.progressRatio,
      scrollProgress.activeSectionId,
    ]
  );

  return (
    <ScrollNavContext.Provider value={value}>
      {children}
    </ScrollNavContext.Provider>
  );
}

const noopSubscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

export function SiteExperienceProvider({ children }: { children: ReactNode }) {
  const isHydrated = useSyncExternalStore(
    noopSubscribe,
    getClientSnapshot,
    getServerSnapshot
  );
  const isWideJourney = useMediaQuery(WIDE_JOURNEY_QUERY);
  const isPortraitPhone = useMediaQuery(PORTRAIT_PHONE_QUERY);
  const isCompactNav = useMediaQuery(COMPACT_NAV_QUERY);
  const isReducedMotion = useMediaQuery(REDUCED_MOTION_QUERY);
  const isTouchOrMobile = useMediaQuery(TOUCH_OR_MOBILE_QUERY);
  const serverClock = useServerClock();

  const [overridePreference, setOverridePreference] =
    useState<GraphicsPreference | null>(null);
  const [runtimeDowngradeReason, setRuntimeDowngradeReason] =
    useState<GraphicsDowngradeReason | null>(null);

  const [isReady, setIsReady] = useState(false);
  const [menuOpenState, setMenuOpenState] = useState(false);
  const [isRegistrationOpen, setIsRegistrationOpen] = useState(false);
  const [registrationWindowState, setRegistrationWindowState] =
    useState<RegistrationWindowState>("upcoming");
  const [activeLegalTab, setActiveLegalTab] = useState<LegalTabId | null>(null);
  const [lastLegalTab, setLastLegalTab] = useState<LegalTabId>("privacy");
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const activeLegalTabRef = useRef<LegalTabId | null>(null);
  const isRegistrationOpenRef = useRef(false);
  const isRegistrationLiveRef = useRef(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const isRegistrationLive =
    serverClock.isReady &&
    (serverClock.previewRegistrationOpen ||
      (REGISTRATION_OPEN && registrationWindowState === "open"));

  const getAudioElement = useCallback(() => audioRef.current, []);

  const isMenuOpen = menuOpenState && (isPortraitPhone || isCompactNav);

  useEffect(() => {
    activeLegalTabRef.current = activeLegalTab;
  }, [activeLegalTab]);

  useEffect(() => {
    isRegistrationOpenRef.current = isRegistrationOpen;
  }, [isRegistrationOpen]);

  useEffect(() => {
    isRegistrationLiveRef.current = isRegistrationLive;
  }, [isRegistrationLive]);

  useEffect(() => {
    if (!serverClock.isReady) {
      return;
    }

    let timerId = 0;
    let disposed = false;

    const evaluateAndSchedule = () => {
      if (disposed) return;
      const now = getServerNowMs();
      const state = getRegistrationWindowStateAt(now);
      setRegistrationWindowState(state);

      if (state === "upcoming" && REGISTRATION_OPEN && Number.isFinite(REGISTRATION_OPEN_AT_MS)) {
        const remaining = REGISTRATION_OPEN_AT_MS - now;
        const delay = Math.max(50, Math.min(2_147_483_647, remaining + 50));
        timerId = window.setTimeout(evaluateAndSchedule, delay);
      } else if (state === "open" && Number.isFinite(REGISTRATION_CLOSE_AT_MS)) {
        const remaining = REGISTRATION_CLOSE_AT_MS - now;
        const delay = Math.max(50, Math.min(2_147_483_647, remaining + 50));
        timerId = window.setTimeout(evaluateAndSchedule, delay);
      }
    };

    timerId = window.setTimeout(evaluateAndSchedule, 0);
    return () => {
      disposed = true;
      if (timerId) window.clearTimeout(timerId);
    };
  }, [serverClock.isReady, serverClock.syncGeneration]);

  const graphicsPreference: GraphicsPreference =
    overridePreference ?? (isHydrated ? readStoredGraphicsPreference() : "auto");

  const detectedTier = useMemo<GraphicsTier>(
    () =>
      isHydrated
        ? detectInitialGraphicsTier({ isTouchOrMobile, isReducedMotion })
        : "high",
    [isHydrated, isTouchOrMobile, isReducedMotion]
  );

  const graphicsTier = useMemo<GraphicsTier>(
    () =>
      resolveEffectiveGraphicsTier(
        graphicsPreference,
        detectedTier,
        runtimeDowngradeReason !== null,
        isTouchOrMobile,
        isReducedMotion
      ),
    [
      graphicsPreference,
      detectedTier,
      runtimeDowngradeReason,
      isTouchOrMobile,
      isReducedMotion,
    ]
  );

  useEffect(() => {
    document.documentElement.dataset.graphicsTier = graphicsTier;
  }, [graphicsTier]);

  const setGraphicsPreference = useCallback((pref: GraphicsPreference) => {
    setOverridePreference(pref);
    writeStoredGraphicsPreference(pref);
    if (pref === "standard") {
      setRuntimeDowngradeReason((prev) =>
        prev === "context-lost" || prev === "webgl-limits" ? prev : null
      );
    }
  }, []);

  const reportRuntimeDowngrade = useCallback(
    (reason: GraphicsDowngradeReason) => {
      setRuntimeDowngradeReason((prev) => prev ?? reason);
    },
    []
  );

  const { startIntro, scrollToHash, refreshTriggers } =
    useScrollChoreography(graphicsTier);
  const welcomeAudio = useWelcomeAudio(HERO_DATA.speech, getAudioElement);

  useStackedCards();
  useSpotlight();

  // Sync html.journey class directly from matchMedia to prevent initial hydration flicker
  useEffect(() => {
    const matchesWide = window.matchMedia(WIDE_JOURNEY_QUERY).matches;
    document.documentElement.classList.toggle("journey", matchesWide);
    refreshTriggers();
  }, [isWideJourney, refreshTriggers]);

  const setIsMenuOpen = useCallback((open: boolean) => {
    setMenuOpenState(open);
  }, []);

  // Lock page scroll when mobile drawer, legal overlay, or registration modal is open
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
    } else {
      htmlEl.style.overflow = "";
      bodyEl.style.overflow = "";
      bodyEl.style.paddingRight = "";
    }

    return () => {
      htmlEl.style.overflow = "";
      bodyEl.style.overflow = "";
      bodyEl.style.paddingRight = "";
    };
  }, [shouldLockDocumentScroll]);

  const openRegistration = useCallback(() => {
    if (!isRegistrationLiveRef.current) {
      return;
    }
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
    if (push && /^#privacy$/.test(window.location.hash)) {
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

      if (hash === "#privacy") {
        event.preventDefault();
        event.stopImmediatePropagation();
        setMenuOpenState(false);
        openLegal("privacy");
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
      if (window.location.hash === "#privacy") {
        openLegal("privacy", false);
      } else {
        closeLegal(false);
      }
    };

    document.addEventListener("click", onDocumentClick, true);
    window.addEventListener("popstate", onPopState);

    let initialTimer: number | null = null;
    if (window.location.hash === "#privacy") {
      initialTimer = window.setTimeout(() => openLegal("privacy", false), 600);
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

  const isOverlayBlockingContent =
    isMobileMenuBlocking || isLegalOpen || isRegistrationOpen;
  const isOverlayBlockingNav =
    isMobileMenuBlocking || isLegalOpen || isRegistrationOpen;

  const contextValue = useMemo<SiteExperienceContextValue>(
    () => ({
      isWideJourney,
      isPortraitPhone,
      isReducedMotion,
      graphicsTier,
      graphicsPreference,
      setGraphicsPreference,
      reportRuntimeDowngrade,
      isReady,
      onPreloaderStart,
      isMenuOpen,
      setIsMenuOpen,
      activeLegalTab,
      lastLegalTab,
      openLegal,
      closeLegal,
      isRegistrationOpen,
      isRegistrationLive,
      registrationWindowState,
      openRegistration,
      closeRegistration,
      isOverlayBlockingContent,
      isOverlayBlockingNav,
      welcomeAudio,
      refreshTriggers,
    }),
    [
      isWideJourney,
      isPortraitPhone,
      isReducedMotion,
      graphicsTier,
      graphicsPreference,
      setGraphicsPreference,
      reportRuntimeDowngrade,
      isReady,
      onPreloaderStart,
      isMenuOpen,
      setIsMenuOpen,
      activeLegalTab,
      lastLegalTab,
      openLegal,
      closeLegal,
      isRegistrationOpen,
      isRegistrationLive,
      registrationWindowState,
      openRegistration,
      closeRegistration,
      isOverlayBlockingContent,
      isOverlayBlockingNav,
      welcomeAudio,
      refreshTriggers,
    ]
  );

  return (
    <SiteExperienceContext.Provider value={contextValue}>
      <ScrollNavProvider isMenuOpen={isMenuOpen}>{children}</ScrollNavProvider>
      <audio
        ref={audioRef}
        id="voice"
        preload="metadata"
        src={HERO_DATA.welcomeAudioSrc}
      />
    </SiteExperienceContext.Provider>
  );
}
