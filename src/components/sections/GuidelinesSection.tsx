import type { GuidelinesData } from "@/types/site";
import { TitleWords } from "./TitleWords";
import styles from "./GuidelinesSection.module.css";

interface GuidelinesSectionProps {
  data: GuidelinesData;
}

export function GuidelinesSection({ data }: GuidelinesSectionProps) {
  return (
    <section className={`sec ${styles.guideSection}`} id={data.id}>
      <div className="eyebrow wrap">
        <b>{data.badge}</b>
        <i />
        <span>{data.eyebrowMeta}</span>
      </div>
      <div className={`wrap content ${styles.guide}`} data-guide-wrap>
        <div className={styles.beastTrack}>
          <div className={styles.beast} data-guide-beast>
            <img
              className={styles.dragon}
              src={data.imageSrc}
              alt={data.imageAlt}
              width={data.imageWidth}
              height={data.imageHeight}
              loading="eager"
              decoding="async"
              data-guide-dragon
            />
          </div>
        </div>
        <div className={styles.guidelineCol}>
          <TitleWords lead={data.titleLead} em={data.titleEm} />
          <ul className={styles.rules}>
            {data.rules.map((rule) => (
              <li key={rule} data-rise>
                {rule}
              </li>
            ))}
          </ul>
          <p style={{ marginTop: 24 }}>
            <span className="btn ghost" aria-disabled="true">
              {data.disabledCtaLabel}
            </span>
          </p>
        </div>
      </div>
    </section>
  );
}

