import type { FaqData } from "@/types/site";
import { FaqAccordion } from "./FaqAccordion";
import { TitleWords } from "./TitleWords";
import styles from "./FaqSection.module.css";

interface FaqSectionProps {
  data: FaqData;
}

export function FaqSection({ data }: FaqSectionProps) {
  return (
    <section className={`sec ${styles.faqSheet}`} id={data.id} data-faq-sheet>
      <div className="eyebrow wrap">
        <b>{data.badge}</b>
        <i />
        <span>{data.eyebrowMeta}</span>
      </div>
      <div className={`wrap ${styles.faq} content`}>
        <div>
          <TitleWords lead={data.titleLead} em={data.titleEm} />
        </div>
        <FaqAccordion items={data.items} />
      </div>
    </section>
  );
}

