/**
 * Official Social Links & Developer Credit — Single Source of Truth
 * -----------------------------------------------------------------
 * Update the 4 URLs below whenever final official links are ready.
 * The footer social icon buttons and developer credit read directly from this file.
 */

export type SocialPlatform = "facebook" | "instagram" | "linkedin" | "whatsapp";

export interface SocialLink {
  readonly platform: SocialPlatform;
  readonly label: string;
  readonly href: string;
}

export interface DeveloperCredit {
  readonly label: string;
  readonly href: string;
}

export const SOCIAL_LINKS: readonly SocialLink[] = [
  {
    platform: "facebook",
    label: "Facebook",
    href: "https://www.facebook.com/SLTC.IEEE.WIE",
  },
  {
    platform: "instagram",
    label: "Instagram",
    href: "https://www.instagram.com/ieee_wie_sltc",
  },
  {
    platform: "linkedin",
    label: "LinkedIn",
    href: "https://www.linkedin.com/company/ieee-wie-sltc",
  },
  {
    platform: "whatsapp",
    label: "WhatsApp Channel",
    href: "https://whatsapp.com/channel/0029Va",
  },
];

export const DEVELOPER_CREDIT: DeveloperCredit = {
  label: "Dev @m3thum.09",
  href: "https://www.linkedin.com/in/methummandinu",
};

