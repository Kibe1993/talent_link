import { NextRequest } from "next/server";
import { requireRole } from "@/lib/server/auth/require-role";
import { eventsService } from "@/lib/server/services/events.service";
import { profileViewSchema } from "@/lib/server/validations/verifications.schemas";
import { json, toProblem } from "@/lib/server/errors";

export async function POST(request: NextRequest) {
  try {
    const principal = await requireRole("employer");
    const body = await request.json();
    const parsed = profileViewSchema.parse(body);
    await eventsService.recordProfileView(parsed.candidateId, principal.userId, "employer");
    return json(204, null);
  } catch (err) {
    return toProblem(err);
  }
}