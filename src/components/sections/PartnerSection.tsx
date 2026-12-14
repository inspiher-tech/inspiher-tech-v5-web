import { ArrowUpRightIcon } from "@/components/layout/Icons";
import type { PartnerData } from "@/types/site";
import { SectionHeadRow } from "./SectionHeadRow";
import styles from "./PartnerSection.module.css";

interface PartnerSectionProps {
  data: PartnerData;
}

export function PartnerSection({ data }: PartnerSectionProps) {
  return (
    <section className="sec" id={data.id}>
      <div className="eyebrow wrap">
        <b>{data.badge}</b>
        <i />
        <span>{data.eyebrowMeta}</span>
      </div>
      <div className="wrap content">
        <SectionHeadRow
          titleLead={data.titleLead}
          titleEm={data.titleEm}
          lead={data.lead}
        />
        <div className={`card spot ${styles.partner}`} data-partner-card>
          <i className={styles.pbrace} aria-hidden="true" data-partner-brace>
            {data.braceSymbol}
          </i>
          <span className="label">{data.cardLabel}</span>
          <h3>{data.cardHeading}</h3>
          <div className={styles.prow} data-partner-row>
            <p>{data.cardDescription}</p>
            <div className={styles.pact}>
              <a className="btn" href={data.sponsorMailHref}>
                {data.sponsorCtaLabel} <ArrowUpRightIcon />
              </a>
              <a className={styles.pmail} href={`mailto:${data.contactEmail}`}>
                <small>{data.contactLead}</small>
                {data.contactEmail}
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

