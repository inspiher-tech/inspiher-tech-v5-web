import { ServerEnvConfig } from "@/server/config/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS: Record<string, string> = {
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
  Pragma: "no-cache",
  "CDN-Cache-Control": "no-store",
  "Vercel-CDN-Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

export async function GET(): Promise<Response> {
  const previewRegistrationOpen =
    ServerEnvConfig.isPreviewRegistrationBypassEnabled();
  return Response.json(
    {
      serverNow: Date.now(),
      ...(previewRegistrationOpen ? { previewRegistrationOpen: true } : {}),
    },
    {
      status: 200,
      headers: NO_STORE_HEADERS,
    }
  );
}

