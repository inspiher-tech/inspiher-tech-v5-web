"use client";

import Image from "next/image";
import { useState, type SVGProps } from "react";
import { MailIcon } from "@/components/layout/Icons";
import type { TeamMember } from "@/types/site";
import styles from "./ContactSection.module.css";

interface TeamRailProps {
  ariaLabel: string;
  members: readonly TeamMember[];
}

function PhoneIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" {...props}>
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.362 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.338 1.85.573 2.81.7A2 2 0 0 1 22 16.92Z" />
    </svg>
  );
}

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

function CommitteeAvatar({
  name,
  src,
  alt,
}: {
  name: string;
  src?: string;
  alt?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className={styles.avatarWrap}>
      <span className={styles.avatarOrbit} aria-hidden="true" />
      <div className={styles.avatarFrame}>
        {src && !imgFailed ? (
          <Image
            className={styles.avatarImg}
            src={src}
            alt={alt ?? `${name} portrait`}
            width={116}
            height={116}
            loading="eager"
            sizes="(max-width: 767px) 112px, 114px"
            onError={() => setImgFailed(true)}
          />
        ) : (
          <span className={styles.avatarFallback} aria-hidden="true">
            {getInitials(name)}
          </span>
        )}
      </div>
    </div>
  );
}

export function TeamRail({ ariaLabel, members }: TeamRailProps) {
  return (
    <ul className={styles.team} aria-label={ariaLabel}>
      {members.map((member) => (
        <li key={member.assignee} className="card" data-rise>
          <CommitteeAvatar
            name={member.assignee}
            src={member.avatarSrc}
            alt={member.avatarAlt}
          />
          <h3 className={styles.memberName}>{member.assignee}</h3>
          <p className={styles.roleHeading}>{member.role}</p>
          <small className={styles.orgLine}>{member.organization}</small>
          {(member.phone || member.email) && (
            <div className={styles.memberLinks}>
              {member.phone && (
                <a
                  className={styles.memberLink}
                  href={`tel:${member.phone.replace(/\s+/g, "")}`}
                >
                  <PhoneIcon className={styles.linkIcon} />
                  <span>{member.phone}</span>
                </a>
              )}
              {member.email && (
                <a
                  className={`${styles.memberLink} ${styles.emailLink}`}
                  href={`mailto:${member.email}`}
                >
                  <MailIcon className={styles.linkIcon} />
                  <span>{member.email}</span>
                </a>
              )}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

