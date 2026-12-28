import { Fragment, type ReactNode } from "react";
import styles from "./RichText.module.css";

export type EmphasisTone = "strong" | "em" | "accent";

export interface EmphasisRule {
  readonly phrase: string;
  readonly tone: EmphasisTone;
}

interface RichTextProps {
  text: string;
  rules: readonly EmphasisRule[];
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function renderEmphasisNodes(text: string, rules: readonly EmphasisRule[]): ReactNode {
  if (!text || rules.length === 0) {
    return text;
  }

  const toneByPhrase = new Map<string, EmphasisTone>();
  const uniquePhrases: string[] = [];

  for (const rule of rules) {
    if (!rule.phrase || toneByPhrase.has(rule.phrase)) continue;
    toneByPhrase.set(rule.phrase, rule.tone);
    uniquePhrases.push(rule.phrase);
  }

  if (uniquePhrases.length === 0) {
    return text;
  }

  // Match longer phrases first so nested terms never split a full highlight.
  uniquePhrases.sort((a, b) => b.length - a.length);
  const pattern = new RegExp(`(${uniquePhrases.map(escapeRegExp).join("|")})`, "g");
  const parts = text.split(pattern);

  return parts.map((part, idx) => {
    const tone = toneByPhrase.get(part);
    if (!tone) {
      return <Fragment key={idx}>{part}</Fragment>;
    }
    if (tone === "strong") {
      return (
        <strong key={idx} className={styles.strong}>
          {part}
        </strong>
      );
    }
    return (
      <em key={idx} className={tone === "accent" ? styles.accent : styles.em}>
        {part}
      </em>
    );
  });
}

export function RichText({ text, rules }: RichTextProps) {
  return <>{renderEmphasisNodes(text, rules)}</>;
}

