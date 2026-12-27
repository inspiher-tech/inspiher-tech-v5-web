import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/sitemap.xml", "/robots.txt"],
      disallow: ["/api/", "/checkin", "/checkin/"],
    },
    sitemap: "https://www.inspiher.tech/sitemap.xml",
    host: "https://www.inspiher.tech",
  };
}

