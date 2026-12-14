import { Fragment } from "react";

interface TitleWordsProps {
  lead: string;
  em: string;
}

function renderSplitWords(text: string, prefix: string) {
  const tokens = text.split(/(\s+)/);
  return tokens.map((token, idx) => {
    if (!token.trim()) {
      return <Fragment key={`${prefix}-sp-${idx}`}>{token}</Fragment>;
    }
    return (
      <span className="w" aria-hidden="true" key={`${prefix}-w-${idx}`}>
        <span>{token}</span>
      </span>
    );
  });
}

export function TitleWords({ lead, em }: TitleWordsProps) {
  const fullLabel = `${lead} ${em}`.replace(/\s+/g, " ").trim();

  return (
    <h2 className="title" aria-label={fullLabel}>
      {renderSplitWords(lead, "lead")}{" "}
      <em>{renderSplitWords(em, "em")}</em>
    </h2>
  );
}

