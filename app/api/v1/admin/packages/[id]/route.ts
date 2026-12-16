import { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/server/auth/require-admin";
import { packagesService } from "@/lib/server/services/packages.service";
import { packageUpdateSchema } from "@/lib/server/validations/packages.schemas";
import { json, toProblem } from "@/lib/server/errors";
import { checkApiRateLimit } from "@/lib/server/rate-limit-guard";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const principal = await requireAdmin();
    const rateLimited = await checkApiRateLimit(request, principal, { tier: "sensitive", action: "api.admin.package" });
    if (rateLimited) return rateLimited;
    const { id } = await params;
    const body = await request.json();
    const parsed = packageUpdateSchema.parse(body);
    const pkg = await packagesService.update(principal, id, {
      name: parsed.name ?? "",
      description: parsed.description ?? "",
      priceCents: parsed.priceCents ?? 0,
      accessDurationDays: parsed.accessDurationDays ?? 0,
      contactUnlockLimit: parsed.contactUnlockLimit ?? -1,
      permittedFeatures: parsed.permittedFeatures ?? [],
      active: parsed.active ?? true,
    });
    return json(200, pkg);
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
    const rateLimited = await checkApiRateLimit(request, principal, { tier: "sensitive", action: "api.admin.package" });
    if (rateLimited) return rateLimited;
    const { id } = await params;
    await packagesService.delete(principal, id);
    return json(204, null);
  } catch (err) {
    return toProblem(err);
  }
}