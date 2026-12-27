import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: "https://inspiher.tech",
      lastModified: new Date("2026-12-27T00:00:00+05:30"),
      changeFrequency: "weekly",
      priority: 1,
    },
  ];
}

