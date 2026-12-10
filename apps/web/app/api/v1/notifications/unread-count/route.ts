import { requireAuth } from "@/lib/server/auth/require-auth";
import { notificationsService } from "@/lib/server/services/notifications.service";
import { json, toProblem } from "@/lib/server/errors";

export async function GET() {
  try {
    const principal = await requireAuth();
    const count = await notificationsService.countUnread(principal.userId);
    return json(200, { count });
  } catch (err) {
    return toProblem(err);
  }
}