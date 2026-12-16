import { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/server/auth/require-admin";
import { categoriesService } from "@/lib/server/services/categories.service";
import { categoryCreateSchema } from "@/lib/server/validations/admin.schemas";
import { json, toProblem } from "@/lib/server/errors";
import { checkApiRateLimit } from "@/lib/server/rate-limit-guard";

export async function GET() {
  try {
    await requireAdmin();
    const items = await categoriesService.list();
    return json(200, { items });
  } catch (err) {
    return toProblem(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const principal = await requireAdmin();
    const rateLimited = await checkApiRateLimit(request, principal, { tier: "sensitive", action: "api.admin.create-category" });
    if (rateLimited) return rateLimited;
    const body = await request.json();
    const parsed = categoryCreateSchema.parse(body);
    const category = await categoriesService.create(principal, {
      name: parsed.name,
      type: parsed.type,
    });
    return json(201, category);
  } catch (err) {
    return toProblem(err);
  }
}