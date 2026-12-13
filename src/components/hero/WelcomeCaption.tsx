"use client";

import { CloseIcon } from "@/components/layout/Icons";
import { useSiteExperience } from "@/components/layout/SiteExperienceProvider";
import styles from "./WelcomeCaption.module.css";

interface WelcomeCaptionProps {
  docked?: boolean;
}

export function WelcomeCaption({ docked = false }: WelcomeCaptionProps) {
  const { welcomeAudio } = useSiteExperience();
  const {
    isSpeaking,
    isDocked,
    activeChunk,
    activeWordIndex,
    progressRatio,
    errorMessage,
    stopSpeak,
  } = welcomeAudio;

  // Render only in the matching slot (docked inside console vs fixed floating)
  if (docked !== isDocked) {
    return null;
  }

  return (
    <div
      className={`${styles.caption} ${docked ? styles.docked : ""}`}
      hidden={!isSpeaking}
    >
      <span className="eq" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      <p>
        {errorMessage
          ? errorMessage
          : activeChunk?.words.map((word, index) => {
              const cls =
                index < activeWordIndex
                  ? styles.on
                  : index === activeWordIndex
                  ? `${styles.on} ${styles.now}`
                  : "";
              return (
                <span key={`${index}-${word}`}>
                  <span className={cls}>{word}</span>{" "}
                </span>
              );
            })}
      </p>
      <button
        type="button"
        aria-label="Stop the welcome"
        onClick={stopSpeak}
      >
        <CloseIcon />
      </button>
      <i
        className={styles.capBar}
        aria-hidden="true"
        style={{ transform: `scaleX(${progressRatio})` }}
      />
    </div>
  );
}

