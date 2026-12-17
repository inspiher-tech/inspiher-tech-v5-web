import type { NextRequest } from "next/server";
import { checkinGateway } from "@/server/checkin/CheckinGateway";

export const runtime = "nodejs";

export async function GET(request: NextRequest): Promise<Response> {
  return checkinGateway.handleCheckinGet(request);
}

export async function POST(request: NextRequest): Promise<Response> {
  return checkinGateway.handleCheckinPost(request);
}

