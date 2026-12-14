import { TitleWords } from "./TitleWords";
import styles from "./SectionHeadRow.module.css";

interface SectionHeadRowProps {
  titleLead: string;
  titleEm: string;
  lead: string;
}

export function SectionHeadRow({ titleLead, titleEm, lead }: SectionHeadRowProps) {
  return (
    <div className={styles.headrow}>
      <TitleWords lead={titleLead} em={titleEm} />
      <p className="lead" data-rise>
        {lead}
      </p>
    </div>
  );
}

