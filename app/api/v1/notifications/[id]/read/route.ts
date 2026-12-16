import { requireAuth } from "@/lib/server/auth/require-auth";
import { notificationsService } from "@/lib/server/services/notifications.service";
import { NextRequest } from "next/server";
import { json, toProblem } from "@/lib/server/errors";
import { checkApiRateLimit } from "@/lib/server/rate-limit-guard";

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const principal = await requireAuth();
    const rateLimited = await checkApiRateLimit(request, principal, { tier: "cheap", action: "api.mark-notification-read" });
    if (rateLimited) return rateLimited;
    const { id } = await context.params;
    await notificationsService.markRead(id, principal.userId);
    return json(200, { ok: true });
  } catch (err) {
    return toProblem(err);
  }
}