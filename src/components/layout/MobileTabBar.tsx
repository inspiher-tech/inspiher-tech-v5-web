"use client";

import type { MobileTabItem } from "@/types/site";
import {
  AboutTabIcon,
  FaqTabIcon,
  HomeTabIcon,
  RoadmapTabIcon,
} from "./Icons";
import { useSiteExperience } from "./SiteExperienceProvider";
import styles from "./MobileTabBar.module.css";

interface MobileTabBarProps {
  tabs: readonly MobileTabItem[];
  registerHref: string;
}

function TabIcon({ icon }: { icon: MobileTabItem["icon"] }) {
  switch (icon) {
    case "home":
      return <HomeTabIcon />;
    case "about":
      return <AboutTabIcon />;
    case "roadmap":
      return <RoadmapTabIcon />;
    case "faq":
      return <FaqTabIcon />;
  }
}

function mapSectionToTabId(sectionId: string): string {
  if (
    sectionId === "guideline" ||
    sectionId === "sponsors" ||
    sectionId === "registration"
  ) {
    return "roadmap";
  }
  if (sectionId === "contact") {
    return "faq";
  }
  return sectionId;
}

export function MobileTabBar({ tabs }: MobileTabBarProps) {
  const {
    showTabBar,
    progressRatio,
    activeSectionId,
    isOverlayBlockingNav,
    openRegistration,
  } = useSiteExperience();

  const mappedTabId = mapSectionToTabId(activeSectionId);

  return (
    <>
      <nav
        className={`${styles.tabbar} ${showTabBar && !isOverlayBlockingNav ? styles.show : ""}`}
        aria-label="Quick"
        data-tabbar
        inert={isOverlayBlockingNav}
      >
        {tabs.map((tab) => {
          const isCurrent = `#${mappedTabId}` === tab.href;
          return (
            <a
              key={tab.href}
              href={tab.href}
              aria-current={isCurrent ? "true" : undefined}
            >
              <TabIcon icon={tab.icon} />
              <span>{tab.label}</span>
            </a>
          );
        })}
        <button
          type="button"
          className={styles.go}
          onClick={openRegistration}
          data-open-registration
        >
          <span>Register</span>
        </button>
      </nav>
      <div
        className={styles.progress}
        aria-hidden="true"
        style={{ transform: `scaleX(${progressRatio})` }}
      />
    </>
  );
}

