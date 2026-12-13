import { requireAuth } from "@/lib/server/auth/require-auth";
import { notificationsService } from "@/lib/server/services/notifications.service";
import { json, toProblem } from "@/lib/server/errors";

export async function PATCH(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const principal = await requireAuth();
    const { id } = await context.params;
    await notificationsService.markRead(id, principal.userId);
    return json(200, { ok: true });
  } catch (err) {
    return toProblem(err);
  }
}