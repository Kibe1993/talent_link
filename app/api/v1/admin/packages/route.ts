import { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/server/auth/require-admin";
import { packagesService } from "@/lib/server/services/packages.service";
import { packageCreateSchema } from "@/lib/server/validations/packages.schemas";
import { json, toProblem } from "@/lib/server/errors";
import { checkApiRateLimit } from "@/lib/server/rate-limit-guard";

export async function GET() {
  try {
    await requireAdmin();
    const items = await packagesService.listAll();
    return json(200, { items });
  } catch (err) {
    return toProblem(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const principal = await requireAdmin();
    const rateLimited = await checkApiRateLimit(request, principal, { tier: "sensitive", action: "api.admin.create-package" });
    if (rateLimited) return rateLimited;
    const body = await request.json();
    const parsed = packageCreateSchema.parse(body);
    const pkg = await packagesService.create(principal, {
      name: parsed.name,
      description: parsed.description ?? "",
      priceCents: parsed.priceCents,
      currency: parsed.currency,
      accessDurationDays: parsed.accessDurationDays,
      contactUnlockLimit: parsed.contactUnlockLimit,
      permittedFeatures: parsed.permittedFeatures,
      packageType: parsed.packageType,
    });
    return json(201, pkg);
  } catch (err) {
    return toProblem(err);
  }
}