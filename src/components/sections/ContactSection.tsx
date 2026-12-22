import { Fragment, type CSSProperties } from "react";
import {
  AtSocialIcon,
  LocationPinIcon,
  MailIcon,
} from "@/components/layout/Icons";
import type { ContactCard, TeamAndContactData } from "@/types/site";
import { TeamRail } from "./TeamRail";
import { TitleWords } from "./TitleWords";
import styles from "./ContactSection.module.css";

interface ContactSectionProps {
  data: TeamAndContactData;
}

function ContactIcon({ icon }: { icon: ContactCard["icon"] }) {
  switch (icon) {
    case "location":
      return <LocationPinIcon />;
    case "mail":
      return <MailIcon />;
    case "social":
      return <AtSocialIcon />;
  }
}

export function ContactSection({ data }: ContactSectionProps) {
  return (
    <section className="sec alt" id={data.id}>
      <div className="eyebrow wrap">
        <b>{data.badge}</b>
        <i />
        <span>{data.eyebrowMeta}</span>
      </div>
      <div className="wrap content">
        <div className={styles.contactHead}>
          <TitleWords lead={data.titleLead} em={data.titleEm} />
          <p className="lead" data-rise>
            {data.lead}
          </p>
        </div>

        <h3 style={{ marginBottom: 22 }}>{data.orgHeading}</h3>

        <div className={styles.info}>
          {data.contactCards.map((card) => (
            <div
              key={card.label}
              className="card spot stk"
              style={{ "--i": card.index } as CSSProperties}
              data-rise
            >
              <div className={styles.infoHead}>
                <ContactIcon icon={card.icon} />
                <span className="label">{card.label}</span>
              </div>
              <p className={styles.infoValue}>
                {card.lines?.map((line, index) => (
                  <Fragment key={line}>
                    {line}
                    {index < card.lines!.length - 1 ? <br /> : null}
                  </Fragment>
                ))}
                {card.emails?.map((email) => {
                  const [local, domain] = email.split("@");
                  return (
                    <a key={email} href={`mailto:${email}`}>
                      {domain ? (
                        <>
                          {local}@
                          <wbr />
                          {domain}
                        </>
                      ) : (
                        email
                      )}
                    </a>
                  );
                })}
              </p>
            </div>
          ))}
        </div>

        <h3 className={styles.teamhead}>{data.teamHeading}</h3>
        <TeamRail ariaLabel={data.teamAriaLabel} members={data.teamMembers} />
      </div>
    </section>
  );
}

