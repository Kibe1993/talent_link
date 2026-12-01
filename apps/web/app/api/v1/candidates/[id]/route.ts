import { NextRequest } from "next/server";
import { optionalAuth } from "@/lib/server/auth/optional-auth";
import { candidatesService } from "@/lib/server/services/candidates.service";
import { json, toProblem } from "@/lib/server/errors";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const viewer = await optionalAuth();
    const { id } = await params;
    const profile = await candidatesService.getById(id, viewer);
    return json(200, profile);
  } catch (err) {
    return toProblem(err);
  }
}