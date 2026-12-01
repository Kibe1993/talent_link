import { pingDatabase } from "@/lib/server/db";
import { json } from "@/lib/server/errors";

export async function GET() {
  const ok = await pingDatabase();
  if (ok) {
    return json(200, { status: "ok" });
  }
  return json(503, { status: "unavailable" });
}