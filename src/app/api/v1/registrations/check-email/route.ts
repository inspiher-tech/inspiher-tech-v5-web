import type { NextRequest } from "next/server";
import { registrationGateway } from "@/server/registration/gateway/RegistrationGateway";

export const runtime = "nodejs";

export async function POST(request: NextRequest): Promise<Response> {
  return registrationGateway.handleCheckEmailPost(request);
}

