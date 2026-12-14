import type { FaqData } from "@/types/site";
import { TitleWords } from "./TitleWords";
import styles from "./FaqSection.module.css";

interface FaqSectionProps {
  data: FaqData;
}

export function FaqSection({ data }: FaqSectionProps) {
  return (
    <section className="sec" id={data.id}>
      <div className="eyebrow wrap">
        <b>{data.badge}</b>
        <i />
        <span>{data.eyebrowMeta}</span>
      </div>
      <div className={`wrap ${styles.faq} content`}>
        <div>
          <TitleWords lead={data.titleLead} em={data.titleEm} />
        </div>
        <div>
          {data.items.map((item) => (
            <details key={item.question} data-rise open={item.defaultOpen}>
              <summary>{item.question}</summary>
              <p>{item.answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

