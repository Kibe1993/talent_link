import { json } from "@/lib/server/errors";

export async function GET() {
  return json(200, { status: "ok" });
}