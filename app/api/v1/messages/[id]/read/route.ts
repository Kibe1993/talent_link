import { NextRequest } from "next/server";
import { requireAuth } from "@/lib/server/auth/require-auth";
import { messagesService } from "@/lib/server/services/messages.service";
import { json, toProblem } from "@/lib/server/errors";

export async function PATCH(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const principal = await requireAuth();
    const { id } = await params;
    await messagesService.markAsRead(id, principal.userId);
    return json(204, null);
  } catch (err) {
    return toProblem(err);
  }
}