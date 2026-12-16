import { NextRequest, NextResponse } from "next/server";
import { rateLimit } from "./rate-limit";
import { problem } from "./errors";
import { log } from "./logger";
import { createHash } from "crypto";

export type RateLimitTier = "auth" | "cheap" | "moderate" | "expensive" | "sensitive";

export interface RateLimitGuardOptions {
  tier: RateLimitTier;
  action: string;
  keySuffix?: string;
}

export type RateLimitDecision = { ok: true } | { ok: false; retryAfter: number };

interface TierConfig {
  limit: number;
  windowMs: number;
  failClosed: boolean;
}

const TIER_CONFIG: Record<RateLimitTier, TierConfig> = {
  auth: { limit: 30, windowMs: 60_000, failClosed: true },
  cheap: { limit: 60, windowMs: 60_000, failClosed: false },
  moderate: { limit: 30, windowMs: 60_000, failClosed: true },
  expensive: { limit: 5, windowMs: 60_000, failClosed: true },
  sensitive: { limit: 10, windowMs: 60_000, failClosed: true },
};

function hashIp(ip: string): string {
  return createHash("sha256").update(ip).digest("hex").slice(0, 16);
}

function buildKey(
  principal: { userId: string } | null,
  ip: string | null,
  options: RateLimitGuardOptions,
): string {
  const suffix = options.keySuffix ? `:${options.keySuffix}` : "";
  if (principal) {
    return `rate:${options.action}:${principal.userId}${suffix}`;
  }
  return `rate:${options.action}:ip:${hashIp(ip ?? "unknown")}${suffix}`;
}

export async function enforceRateLimit(
  principal: { userId: string } | null,
  ip: string | null,
  options: RateLimitGuardOptions,
): Promise<RateLimitDecision> {
  const config = TIER_CONFIG[options.tier];
  const key = buildKey(principal, ip, options);

  try {
    const result = await rateLimit(key, config.limit, config.windowMs);
    if (!result.allowed) {
      return { ok: false, retryAfter: result.retryAfter };
    }
    return { ok: true };
  } catch (err) {
    if (config.failClosed) {
      log.error("ratelimit.store.unavailable.fail_closed", {
        action: options.action,
        tier: options.tier,
        err: err instanceof Error ? err.message : String(err),
      });
      return { ok: false, retryAfter: 60 };
    }
    log.warn("ratelimit.store.unavailable.fail_open", {
      action: options.action,
      tier: options.tier,
      err: err instanceof Error ? err.message : String(err),
    });
    return { ok: true };
  }
}

export function extractIp(request: NextRequest): string | null {
  return (
    request.headers.get("x-real-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    null
  );
}

export async function checkApiRateLimit(
  request: NextRequest,
  principal: { userId: string } | null,
  options: RateLimitGuardOptions,
): Promise<NextResponse | null> {
  const ip = extractIp(request);
  const decision = await enforceRateLimit(principal, ip, options);
  if (!decision.ok) {
    return problem(429, "rate_limited", "Too Many Requests", `Retry after ${decision.retryAfter} seconds.`);
  }
  return null;
}