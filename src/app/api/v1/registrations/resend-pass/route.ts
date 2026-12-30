import type { NextRequest } from "next/server";
import { registrationGateway } from "@/server/registration/gateway/RegistrationGateway";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: NextRequest): Promise<Response> {
  return registrationGateway.handleResendPassPost(request);
}

