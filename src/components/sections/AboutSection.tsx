import type { CSSProperties } from "react";
import {
  ArrowUpRightIcon,
  CodeBracketsIcon,
  GraduationCapIcon,
} from "@/components/layout/Icons";
import { ABOUT_FOCUS_RULES, ABOUT_LEAD_RULES } from "@/data/about";
import type { AboutData } from "@/types/site";
import { RichText } from "./RichText";
import { TitleWords } from "./TitleWords";
import styles from "./AboutSection.module.css";

interface AboutSectionProps {
  data: AboutData;
  bustSrc: string;
}

export function AboutSection({ data, bustSrc }: AboutSectionProps) {
  return (
    <section className="sec" id={data.id}>
      <div className="eyebrow wrap">
        <b>{data.badge}</b>
        <i />
        <span>{data.eyebrowMeta}</span>
      </div>
      <div className="wrap split">
        <div className={`content stack ${styles.aboutStack}`}>
          <div>
            <TitleWords lead={data.titleLead} em={data.titleEm} />
            <p className="lead" data-rise>
              <RichText text={data.lead} rules={ABOUT_LEAD_RULES} />
            </p>
            <a
              className="link"
              href={data.roadmapLink.href}
              data-rise
              style={{ marginTop: 22 }}
            >
              {data.roadmapLink.label} <ArrowUpRightIcon />
            </a>
          </div>

          <ul className={styles.stats} data-stats>
            {data.stats.map((stat) => (
              <li key={stat.label}>
                <b data-count={stat.count}>{stat.formatted}</b>
                <span>{stat.label}</span>
              </li>
            ))}
          </ul>

          <div className={styles.cards}>
            {data.focusCards.map((card) => (
              <article
                key={card.label}
                className="card spot stk"
                style={{ "--i": card.index } as CSSProperties}
                data-rise
              >
                <span className="ico" aria-hidden="true">
                  {card.icon === "learning" ? (
                    <GraduationCapIcon />
                  ) : (
                    <CodeBracketsIcon />
                  )}
                </span>
                <span className="label">{card.label}</span>
                <p>
                  <RichText text={card.description} rules={ABOUT_FOCUS_RULES} />
                </p>
              </article>
            ))}
          </div>

          <div>
            <span className="label">{data.objectivesLabel}</span>
            <h3 style={{ marginTop: 10 }}>{data.objectivesHeading}</h3>
            <ul className={styles.goals}>
              {data.objectives.map((objective) => (
                <li key={objective} data-rise>
                  {objective}
                </li>
              ))}
            </ul>
          </div>

          <div className="card spot" data-rise>
            <span className="label">{data.audienceLabel}</span>
            <h3 style={{ marginTop: 14 }}>{data.audienceHeading}</h3>
            <ul className={styles.chips}>
              {data.audienceChips.map((chip) => (
                <li key={chip}>{chip}</li>
              ))}
            </ul>
          </div>
        </div>

        <div className="dock" aria-hidden="true">
          <div className="stick">
            <span className="bgword">{data.dockBgWord}</span>
            <div className="anchor" data-anchor="about">
              <img data-bust src={bustSrc} alt="" loading="eager" decoding="async" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

