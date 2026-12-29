import type { RoadmapData } from "@/types/site";
import { RoadmapTimelineGrid } from "./RoadmapTimelineGrid";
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
              <img data-bust src={bustSrc} alt="" loading="eager" decoding="async" />
            </div>
          </div>
        </div>

        <div className={`content ${styles.roadmapTitleWrap}`}>
          <div className="solo" aria-hidden="true">
            <div className="anchor" data-anchor="solo">
              <img data-bust src={bustSrc} alt="" loading="eager" decoding="async" />
            </div>
          </div>

          <TitleWords lead={data.titleLead} em={data.titleEm} />
          <p className={`lead ${styles.roadmapLead}`} data-rise>
            {data.lead}
          </p>

          <RoadmapTimelineGrid steps={data.steps} />
        </div>
      </div>
    </section>
  );
}
