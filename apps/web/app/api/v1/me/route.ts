import { requireAuth } from "@/lib/server/auth/require-auth";
import { usersService } from "@/lib/server/services/users.service";
import { json, toProblem } from "@/lib/server/errors";

export async function GET() {
  try {
    const principal = await requireAuth();
    const user = await usersService.getCurrent(principal);
    return json(200, user);
  } catch (err) {
    return toProblem(err);
  }
}