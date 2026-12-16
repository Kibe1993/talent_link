import { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/server/auth/require-admin";
import { categoriesService } from "@/lib/server/services/categories.service";
import { categoryUpdateSchema } from "@/lib/server/validations/admin.schemas";
import { json, toProblem } from "@/lib/server/errors";
import { checkApiRateLimit } from "@/lib/server/rate-limit-guard";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const principal = await requireAdmin();
    const rateLimited = await checkApiRateLimit(request, principal, { tier: "sensitive", action: "api.admin.category" });
    if (rateLimited) return rateLimited;
    const { id } = await params;
    const body = await request.json();
    const parsed = categoryUpdateSchema.parse(body);
    const category = await categoriesService.update(principal, id, {
      name: parsed.name ?? "",
      type: parsed.type ?? "skill",
      active: parsed.active ?? true,
    });
    return json(200, category);
  } catch (err) {
    return toProblem(err);
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const principal = await requireAdmin();
    const rateLimited = await checkApiRateLimit(request, principal, { tier: "sensitive", action: "api.admin.category" });
    if (rateLimited) return rateLimited;
    const { id } = await params;
    await categoriesService.delete(principal, id);
    return json(204, null);
  } catch (err) {
    return toProblem(err);
  }
}