import type { LegalData } from "@/types/site";

export const LEGAL_DATA: LegalData = {
  creditsTitleLead: "Made by people.",
  creditsTitleEm: "Voiced by AI.",
  creditsSectionLabel: "Credits",
  creditsEntries: [
    {
      term: "Design, 3D motion & development",
      detail: "Methum Mandinu",
    },
    {
      term: "Event content & character image selection",
      detail: "Sadewmina Prabashwara",
    },
    {
      term: "Event",
      detail:
        "InspiHER{Tech} V5.0, an Agentic AI coding competition by the IEEE WIE Student Branch Affinity Group of SLTC",
    },
    {
      term: "Character & voice",
      detail:
        "The character image and her welcome voice are AI-generated. The lip movement is an animated effect, not a recording of a person.",
    },
    {
      term: "Type",
      detail: "Bebas Neue, Space Grotesk, Space Mono and Shock Surgent",
    },
    {
      term: "Built with",
      detail: "GSAP, Three.js and Lenis",
    },
  ],
  creditsFooterPrefix: "Read how we handle your data in the ",
  creditsFooterLinkLabel: "privacy policy",
  creditsFooterSuffix: ".",
  privacyTitleLead: "Your data,",
  privacyTitleEm: "handled with care.",
  privacyMeta:
    "Last updated 10 December 2026 · Applies to this website and to registration and participation in InspiHER{Tech} V5.0",
  privacyGlance: [
    {
      label: "We ask for",
      text: "Your name, email, mobile number, university details and team details.",
    },
    {
      label: "We use it to",
      text: "Check eligibility, run the competition, contact you and publish results.",
    },
    {
      label: "We never",
      text: "Sell your data or use it for anything unrelated to the event.",
    },
    {
      label: "You can",
      text: "Ask to see, correct or delete it, withdraw consent, or complain to the regulator.",
    },
  ],
  privacySections: [
    {
      id: "p1",
      number: "1",
      title: "Who we are",
      blocks: [
        {
          kind: "p",
          paragraph: {
            parts: [
              { text: "The data controller is the " },
              {
                text: "IEEE WIE Student Branch Affinity Group of Sri Lanka Technological Campus (SLTC)",
                bold: true,
              },
              {
                text: ", Padukka, Sri Lanka, the organizer of InspiHER{Tech} V5.0. In this policy “we” means that organizing team. You can reach us at ",
              },
              {
                text: "inspiher.tech@sltc.edu.lk",
                href: "mailto:inspiher.tech@sltc.edu.lk",
              },
              { text: "." },
            ],
          },
        },
        {
          kind: "p",
          paragraph: {
            parts: [
              { text: "We handle personal data under Sri Lanka’s " },
              {
                text: "Personal Data Protection Act, No. 9 of 2022",
                bold: true,
              },
              {
                text: " (as amended by Act No. 22 of 2025). The main obligations of the Act take effect on 1 January 2027. We follow them from the first day we collect any data.",
              },
            ],
          },
        },
      ],
    },
    {
      id: "p2",
      number: "2",
      title: "What we collect",
      blocks: [
        {
          kind: "ul",
          items: [
            {
              leadBold: "Identity and contact:",
              parts: [{ text: " full name, email address and mobile number." }],
            },
            {
              leadBold: "Eligibility:",
              parts: [
                {
                  text: " your university or institution, year of study, field of study and, where we need to verify eligibility, a student ID or similar proof.",
                },
              ],
            },
            {
              leadBold: "Team details:",
              parts: [
                {
                  text: " team name and the names and contact details of your team members, given by the person who registers the team.",
                },
              ],
            },
            {
              leadBold: "Participation:",
              parts: [
                {
                  text: " competition submissions, quiz answers, scores and attendance.",
                },
              ],
            },
            {
              leadBold: "Winners' photos:",
              parts: [
                {
                  text: " if your team wins, a photo of the team taken at or after the event.",
                },
              ],
            },
            {
              leadBold: "Messages:",
              parts: [
                {
                  text: " anything you send us, such as questions by email.",
                },
              ],
            },
            {
              leadBold: "Technical data:",
              parts: [
                {
                  text: " your device sends your IP address to the file providers listed in section 11 when the site loads.",
                },
              ],
            },
          ],
        },
        {
          kind: "p",
          paragraph: {
            parts: [
              {
                text: "We collect only what we need. If a field is optional, the form says so.",
              },
            ],
          },
        },
      ],
    },
    {
      id: "p3",
      number: "3",
      title: "Why we use it",
      blocks: [
        {
          kind: "p",
          paragraph: {
            parts: [
              {
                text: "We use your data for these purposes, each with its lawful ground under the Act:",
              },
            ],
          },
        },
        {
          kind: "ul",
          items: [
            {
              leadBold: "Run the event",
              parts: [
                {
                  text: " (registration, eligibility checks, teams, scoring, certificates, prizes, results): to take part in the competition at your request, and our legitimate interest in running it fairly.",
                },
              ],
            },
            {
              leadBold: "Contact you",
              parts: [
                {
                  text: " about your registration, schedule changes and the event: to take part at your request.",
                },
              ],
            },
            {
              leadBold: "Announce winning teams:",
              parts: [
                {
                  text: " after the event we publish the team name, members' names, university and a team photo, on our website and social media. This is part of entering the competition, and the registration form tells you so before you submit.",
                },
              ],
            },
            {
              leadBold: "Keep it fair and secure",
              parts: [
                {
                  text: " (stopping duplicate or fraudulent entries): our legitimate interest.",
                },
              ],
            },
            {
              leadBold: "Report to SLTC and IEEE",
              parts: [
                {
                  text: " on the event: our legitimate interest, using counts and summaries wherever possible.",
                },
              ],
            },
            {
              leadBold: "Meet legal duties",
              parts: [{ text: " when the law requires it." }],
            },
          ],
        },
      ],
    },
    {
      id: "p4",
      number: "4",
      title: "Who we share it with",
      blocks: [
        {
          kind: "ul",
          items: [
            {
              leadBold: "Organizing team, mentors and judges",
              parts: [{ text: " who need it to run and assess the event." }],
            },
            {
              leadBold: "Service providers",
              parts: [
                {
                  text: " who process data for us, such as form, email and coding-assessment platforms. They act on our instructions.",
                },
              ],
            },
            {
              leadBold: "SLTC and IEEE WIE",
              parts: [{ text: " for event administration and reporting." }],
            },
            {
              leadBold: "Authorities",
              parts: [{ text: " if the law or a lawful order requires it." }],
            },
          ],
        },
        {
          kind: "p",
          paragraph: {
            parts: [
              {
                text: "We do not sell personal data, and we do not pass it to sponsors or other third parties for their own use.",
              },
            ],
          },
        },
      ],
    },
    {
      id: "p5",
      number: "5",
      title: "Where it is kept",
      blocks: [
        {
          kind: "p",
          paragraph: {
            parts: [
              {
                text: "Your data is kept on systems used by the organizing team and by the service providers above. Some providers store data outside Sri Lanka. When that happens we use providers that protect data to a standard the Act accepts, or we ask for your consent.",
              },
            ],
          },
        },
      ],
    },
    {
      id: "p6",
      number: "6",
      title: "How long we keep it",
      blocks: [
        {
          kind: "p",
          paragraph: {
            parts: [
              { text: "We keep registration and participation data until " },
              { text: "12 months after the event ends", bold: true },
              {
                text: ", then delete or anonymise it. Records we need to answer a complaint or meet a legal duty are kept only as long as that need lasts. Winners' announcements stay online as a record of the event.",
              },
            ],
          },
        },
      ],
    },
    {
      id: "p7",
      number: "7",
      title: "Security",
      blocks: [
        {
          kind: "p",
          paragraph: {
            parts: [
              {
                text: "We limit access to people who need it, use trusted platforms with sign-in protection, and keep only the data we need. If a breach is likely to put you at risk, we will tell you and the Data Protection Authority as the law requires.",
              },
            ],
          },
        },
      ],
    },
    {
      id: "p8",
      number: "8",
      title: "Your rights",
      blocks: [
        {
          kind: "p",
          paragraph: {
            parts: [{ text: "Under the Act you can ask us to:" }],
          },
        },
        {
          kind: "ul",
          items: [
            {
              parts: [
                { text: "give you access to the personal data we hold about you;" },
              ],
            },
            {
              parts: [
                { text: "correct or complete data that is wrong or missing;" },
              ],
            },
            {
              parts: [{ text: "erase your data, where the law allows;" }],
            },
            {
              parts: [
                {
                  text: "object to processing, and withdraw consent where we rely on it (this does not affect what we did before);",
                },
              ],
            },
            {
              parts: [
                {
                  text: "review a decision made only by automated means. We do not make such decisions.",
                },
              ],
            },
          ],
        },
        {
          kind: "p",
          paragraph: {
            parts: [
              { text: "Email " },
              {
                text: "inspiher.tech@sltc.edu.lk",
                href: "mailto:inspiher.tech@sltc.edu.lk?subject=Data%20request%20-%20InspiHER%20Tech%20V5.0",
              },
              {
                text: " with your request and the name you registered with. Registration details cannot be edited online, so check them before you submit. If you spot a factual error, such as a typo in a name, email or mobile number, email us from the address you registered with before registration closes and we will correct it (see section 9). We reply within the time the law sets. If you are not satisfied with our answer, you can appeal to the ",
              },
              { text: "Data Protection Authority of Sri Lanka", bold: true },
              { text: " (dpa.gov.lk)." },
            ],
          },
        },
      ],
    },
    {
      id: "p9",
      number: "9",
      title: "Registration and publishing",
      blocks: [
        {
          kind: "ul",
          items: [
            {
              leadBold: "One registration per person.",
              parts: [
                {
                  text: " Each email address can register once, and a person who is already in one team cannot join another.",
                },
              ],
            },
            {
              leadBold: "Registration is final.",
              parts: [
                {
                  text: " Once a team is registered, its details cannot be edited online. Check names, emails and mobile numbers before you submit. If you find a genuine error, such as a typo, email us from the address you registered with before registration closes and we will correct it. Changing team members or the team itself is not a correction and is not allowed after registration.",
                },
              ],
            },
            {
              leadBold: "Winners are announced.",
              parts: [
                {
                  text: " Publishing the winning teams' names, university and photo is part of the competition. If you have a concern, email us before the results are announced and we will consider it.",
                },
              ],
            },
          ],
        },
        {
          kind: "p",
          paragraph: {
            parts: [
              {
                text: "If we ever want to use your data for anything else beyond running the event, such as sharing your details with a sponsor, we will ask for your separate consent first.",
              },
            ],
          },
        },
      ],
    },
    {
      id: "p10",
      number: "10",
      title: "Under 18s",
      blocks: [
        {
          kind: "p",
          paragraph: {
            parts: [
              {
                text: "InspiHER{Tech} is for undergraduates. If you are under 18, a parent or guardian must agree to your registration. We will ask for that.",
              },
            ],
          },
        },
      ],
    },
    {
      id: "p11",
      number: "11",
      title: "This website",
      blocks: [
        {
          kind: "p",
          paragraph: {
            parts: [
              {
                text: "This site has no accounts, cookies, analytics or ads, and stores nothing in your browser. To load scripts and fonts, your browser requests files from ",
              },
              { text: "cdnjs.cloudflare.com", bold: true },
              { text: ", " },
              { text: "cdn.jsdelivr.net", bold: true },
              { text: " and " },
              { text: "Google Fonts", bold: true },
              {
                text: ". Those providers can see your IP address, as with any site that uses them. The welcome voice plays only after you press Play. Email links open your own email app.",
              },
            ],
          },
        },
      ],
    },
    {
      id: "p12",
      number: "12",
      title: "Changes and contact",
      blocks: [
        {
          kind: "p",
          paragraph: {
            parts: [
              {
                text: "If we change this policy in a way that matters, we will update the date above and tell registered participants by email. Questions or requests: ",
              },
              {
                text: "inspiher.tech@sltc.edu.lk",
                href: "mailto:inspiher.tech@sltc.edu.lk",
              },
              { text: "." },
            ],
          },
        },
      ],
    },
  ],
};

