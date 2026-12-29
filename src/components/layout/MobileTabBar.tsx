"use client";

import type { MobileTabItem } from "@/types/site";
import styles from "./MobileTabBar.module.css";

interface MobileTabBarProps {
  tabs: readonly MobileTabItem[];
  registerHref: string;
}

export function MobileTabBar(props: MobileTabBarProps) {
  void props;

  return (
    <div
      className={styles.progress}
      aria-hidden="true"
      style={{ transform: "scaleX(var(--scroll-progress, 0))" }}
    />
  );
}
