import { NextRequest } from "next/server";
import { requireAuth } from "@/lib/server/auth/require-auth";
import { notificationsService } from "@/lib/server/services/notifications.service";
import { json, toProblem } from "@/lib/server/errors";

export async function GET(request: NextRequest) {
  try {
    const principal = await requireAuth();
    const url = new URL(request.url);
    const limit = Math.min(parseInt(url.searchParams.get("limit") ?? "20", 10) || 20, 100);
    const offset = parseInt(url.searchParams.get("offset") ?? "0", 10) || 0;
    const notifications = await notificationsService.listForUser(principal.userId, limit, offset);
    return json(200, { notifications });
  } catch (err) {
    return toProblem(err);
  }
}