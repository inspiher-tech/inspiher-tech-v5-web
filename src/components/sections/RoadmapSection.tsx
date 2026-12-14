import type { CSSProperties } from "react";
import { ArrowUpRightIcon } from "@/components/layout/Icons";
import type { RoadmapData } from "@/types/site";
import { RoadmapStepCountdown } from "./RoadmapStepCountdown";
import { TitleWords } from "./TitleWords";
import styles from "./RoadmapSection.module.css";

interface RoadmapSectionProps {
  data: RoadmapData;
  bustSrc: string;
}

export function RoadmapSection({ data, bustSrc }: RoadmapSectionProps) {
  return (
    <section className="sec alt" id={data.id}>
      <div className="eyebrow wrap">
        <b>{data.badge}</b>
        <i />
        <span>{data.eyebrowMeta}</span>
      </div>
      <div className="wrap split flip">
        <div className="dock" aria-hidden="true">
          <div className="stick">
            <span className="bgword">{data.dockBgWord}</span>
            <div className="anchor" data-anchor="road">
              <img data-bust src={bustSrc} alt="" />
            </div>
          </div>
        </div>

        <div className={`content ${styles.roadmapTitleWrap}`}>
          <div className="solo" aria-hidden="true">
            <div className="anchor" data-anchor="solo">
              <img data-bust src={bustSrc} alt="" />
            </div>
          </div>

          <TitleWords lead={data.titleLead} em={data.titleEm} />
          <p className="lead" data-rise>
            {data.lead}
          </p>

          <ol className={styles.sessions}>
            {data.steps.map((step) => (
              <li
                key={step.numberLabel}
                className={`${styles.step} card spot stk`}
                style={{ "--i": step.index } as CSSProperties}
              >
                <div className={styles.stephead}>
                  <span>{step.category}</span>
                  <RoadmapStepCountdown untilIso={step.untilIso} />
                </div>
                <div className={styles.stepbody}>
                  <span className={styles.num} aria-hidden="true">
                    {step.numberLabel}
                  </span>
                  <div>
                    <h3>{step.title}</h3>
                    <p>{step.description}</p>
                    <dl className={styles.facts}>
                      {step.facts.map((fact) => (
                        <div key={fact.label}>
                          <dt>{fact.label}</dt>
                          <dd>
                            {fact.dateTime ? (
                              <time dateTime={fact.dateTime}>{fact.value}</time>
                            ) : (
                              fact.value
                            )}
                          </dd>
                        </div>
                      ))}
                    </dl>
                    <a className="link" href={step.askEmailHref}>
                      {step.askLabel} <ArrowUpRightIcon />
                    </a>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

