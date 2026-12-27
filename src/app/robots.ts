import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/sitemap.xml", "/robots.txt"],
      disallow: ["/api/", "/checkin", "/checkin/"],
    },
    sitemap: "https://inspiher.tech/sitemap.xml",
    host: "https://inspiher.tech",
  };
}

