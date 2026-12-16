import { NextRequest } from "next/server";
import { requireAuth } from "@/lib/server/auth/require-auth";
import { messagesService } from "@/lib/server/services/messages.service";
import { json, toProblem } from "@/lib/server/errors";
import { checkApiRateLimit } from "@/lib/server/rate-limit-guard";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const principal = await requireAuth();
    const rateLimited = await checkApiRateLimit(request, principal, { tier: "cheap", action: "api.mark-read" });
    if (rateLimited) return rateLimited;
    const { id } = await params;
    await messagesService.markAsRead(id, principal.userId);
    return json(204, null);
  } catch (err) {
    return toProblem(err);
  }
}