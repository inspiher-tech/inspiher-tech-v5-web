import type { CtaData } from "@/types/site";
import { CtaRegisterTrigger } from "./CtaRegisterTrigger";
import { TitleWords } from "./TitleWords";
import styles from "./CtaSection.module.css";

interface CtaSectionProps {
  data: CtaData;
}

export function CtaSection({ data }: CtaSectionProps) {
  return (
    <section className={`sec ${styles.cta}`} id={data.id}>
      <div className={styles.backdrop} aria-hidden="true" />
      <div className={styles.run} aria-hidden="true" data-cta-run>
        {data.runningText}
      </div>
      <div className="wrap content">
        <span className="label" style={{ marginBottom: 20 }}>
          {data.label}
        </span>
        <TitleWords lead={data.titleLead} em={data.titleEm} />
        <p className="lead" data-rise>
          {data.lead}
        </p>
        <CtaRegisterTrigger label="Register Now" />
      </div>
    </section>
  );
}

