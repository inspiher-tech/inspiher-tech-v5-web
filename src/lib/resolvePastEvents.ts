import fs from "node:fs";
import path from "node:path";
import type { PastEventItem, ResolvedPastEventItem } from "@/data/pastEvents";

const SUPPORTED_EXTS = [".webp", ".jpg", ".jpeg", ".png"] as const;

export function resolvePastEvents(
  items: readonly PastEventItem[]
): readonly ResolvedPastEventItem[] {
  const publicDir = path.join(process.cwd(), "public");

  return items.map((item) => {
    const normalized = item.imageSrc.replace(/^\/+/, "");
    const ext = path.extname(normalized);
    const baseWithoutExt = ext ? normalized.slice(0, -ext.length) : normalized;
    const candidates = [
      normalized,
      ...SUPPORTED_EXTS.map((candidateExt) => `${baseWithoutExt}${candidateExt}`),
    ];

    for (const candidate of candidates) {
      const absPath = path.join(publicDir, candidate);
      if (fs.existsSync(absPath)) {
        return {
          ...item,
          hasImage: true,
          resolvedSrc: `/${candidate.replace(/\\/g, "/")}`,
        };
      }
    }

    return {
      ...item,
      hasImage: false,
      resolvedSrc: null,
    };
  });
}

