import { requireAdmin } from "@/lib/server/auth/require-admin";
import { json, toProblem } from "@/lib/server/errors";

export async function GET() {
  try {
    await requireAdmin();
    return json(200, { ok: true });
  } catch (err) {
    return toProblem(err);
  }
}