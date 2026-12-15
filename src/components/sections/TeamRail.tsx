"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { TeamMember } from "@/types/site";
import styles from "./ContactSection.module.css";

interface TeamRailProps {
  ariaLabel: string;
  members: readonly TeamMember[];
}

export function TeamRail({ ariaLabel, members }: TeamRailProps) {
  const listRef = useRef<HTMLUListElement | null>(null);
  const total = members.length;
  const [activeIndex, setActiveIndex] = useState(0);

  const handleScroll = useCallback(() => {
    const list = listRef.current;
    if (!list || total === 0) return;
    const maxScroll = list.scrollWidth - list.clientWidth;
    const progress = maxScroll > 0 ? list.scrollLeft / maxScroll : 0;
    setActiveIndex(Math.round(progress * (total - 1)));
  }, [total]);

  useEffect(() => {
    handleScroll();
  }, [handleScroll]);

  return (
    <>
      <ul
        ref={listRef}
        className={styles.team}
        tabIndex={0}
        aria-label={ariaLabel}
        onScroll={handleScroll}
      >
        {members.map((member, index) => (
          <li key={`${member.role}-${index}`} className="card spot" data-rise>
            <span className={styles.mark} aria-hidden="true">
              {"{ }"}
            </span>
            <h3>{member.role}</h3>
            <small>{member.organization}</small>
            <em>{member.assignee}</em>
          </li>
        ))}
      </ul>
      <div className={styles.rail} aria-hidden="true">
        <i>
          <b style={{ transform: `scaleX(${(activeIndex + 1) / Math.max(1, total)})` }} />
        </i>
        <span>
          {activeIndex + 1} / {total}
        </span>
      </div>
    </>
  );
}

