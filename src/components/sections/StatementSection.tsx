import { Fragment } from "react";
import type { StatementData } from "@/types/site";
import styles from "./StatementSection.module.css";

interface StatementSectionProps {
  data: StatementData;
}

function splitStatementTokens(text: string, highlight: boolean, prefix: string) {
  return text.split(/(\s+)/).map((token, idx) => {
    if (!token.trim()) {
      return <Fragment key={`${prefix}-sp-${idx}`}>{token}</Fragment>;
    }
    return (
      <span
        key={`${prefix}-w-${idx}`}
        className={`${styles.s} ${highlight ? styles.hl : ""}`}
        aria-hidden="true"
        data-statement-word
      >
        {token}
      </span>
    );
  });
}

export function StatementSection({ data }: StatementSectionProps) {
  const fullLabel = `${data.leadText} ${data.highlightText}`.trim();

  return (
    <section className={styles.statement} aria-label={data.ariaLabel}>
      <div className="wrap">
        <p aria-label={fullLabel} data-statement-p>
          {splitStatementTokens(data.leadText, false, "lead")}{" "}
          {splitStatementTokens(data.highlightText, true, "hl")}
        </p>
      </div>
    </section>
  );
}

