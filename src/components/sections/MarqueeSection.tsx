import type { MarqueeData } from "@/types/site";
import styles from "./MarqueeSection.module.css";

interface MarqueeSectionProps {
  data: MarqueeData;
}

export function MarqueeSection({ data }: MarqueeSectionProps) {
  const passes = Array.from({ length: data.repeatCount }, (_, i) => i);

  return (
    <div className={styles.marquee} aria-hidden="true" data-marquee>
      <div data-marquee-track>
        {passes.map((passIndex) =>
          data.items.map((item) => (
            <span key={`${passIndex}-${item}`}>{item}</span>
          ))
        )}
      </div>
    </div>
  );
}

