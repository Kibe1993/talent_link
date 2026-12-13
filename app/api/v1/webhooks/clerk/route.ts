import { Webhook } from "svix";
import { webhooksService } from "@/lib/server/services/webhooks.service";
import { rateLimit, WEBHOOK_RATE_LIMIT } from "@/lib/server/rate-limit";
import { json, toProblem } from "@/lib/server/errors";
import { ErrDuplicateEvent, ErrUnauthenticated } from "@/lib/server/errors";
import { log } from "@/lib/server/logger";

export async function POST(request: Request) {
  try {
    const secret = process.env.CLERK_WEBHOOK_SECRET;
    if (!secret) {
      return json(503, { error: "CLERK_WEBHOOK_SECRET not configured" });
    }

    const svixId = request.headers.get("svix-id");
    const svixSignature = request.headers.get("svix-signature");
    const svixTimestamp = request.headers.get("svix-timestamp");

    if (!svixId || !svixSignature || !svixTimestamp) {
      throw ErrUnauthenticated;
    }

    const rateLimitResult = await rateLimit(`webhook:${svixId}`, WEBHOOK_RATE_LIMIT);
    if (!rateLimitResult.allowed) {
      return json(429, { error: "Rate limit exceeded" });
    }

    const rawBody = await request.text();

    const wh = new Webhook(secret);
    const evt = wh.verify(rawBody, {
      "svix-id": svixId,
      "svix-signature": svixSignature,
      "svix-timestamp": svixTimestamp,
    }) as unknown as {
      type: string;
      data: {
        id: string;
        email_addresses?: { email_address: string }[];
        public_metadata?: { role?: unknown };
        unsafe_metadata?: { role?: unknown };
      };
    };

    const email = evt.data.email_addresses?.[0]?.email_address ?? null;
    const publicRole = evt.data.public_metadata?.role;
    const unsafeRole = evt.data.unsafe_metadata?.role;

    await webhooksService.applyClerkEvent({
      svixId,
      eventType: evt.type,
      clerkUserId: evt.data.id,
      email,
      publicRole,
      unsafeRole,
    });

    return new Response(null, { status: 204 });
  } catch (err) {
    if (err === ErrDuplicateEvent) {
      return new Response(null, { status: 204 });
    }
    log.warn("webhook.clerk.failed", { err: err instanceof Error ? err.message : String(err) });
    return toProblem(err);
  }
}