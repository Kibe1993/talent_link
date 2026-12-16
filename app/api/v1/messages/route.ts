import { NextRequest } from "next/server";
import { requireAuth } from "@/lib/server/auth/require-auth";
import { requireRole } from "@/lib/server/auth/require-role";
import { messagesService } from "@/lib/server/services/messages.service";
import { sendMessageSchema } from "@/lib/server/validations/messages.schemas";
import { json, toProblem } from "@/lib/server/errors";
import { checkApiRateLimit } from "@/lib/server/rate-limit-guard";

export async function POST(request: NextRequest) {
  try {
    const principal = await requireRole("employer");
    const rateLimited = await checkApiRateLimit(request, principal, { tier: "moderate", action: "api.message" });
    if (rateLimited) return rateLimited;
    const body = await request.json();
    const parsed = sendMessageSchema.parse(body);
    const message = await messagesService.send(principal.userId, {
      candidateId: parsed.candidateId,
      subject: parsed.subject,
      body: parsed.body,
    });
    return json(201, message);
  } catch (err) {
    return toProblem(err);
  }
}

export async function GET(request: NextRequest) {
  try {
    const principal = await requireAuth();
    const unreadOnly = new URL(request.url).searchParams.get("unread") === "true";
    const messages = await messagesService.list(principal, unreadOnly);
    return json(200, { messages });
  } catch (err) {
    return toProblem(err);
  }
}