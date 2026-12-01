import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { log } from "./logger";

export const AUTH_RATE_LIMIT = 30;
export const WEBHOOK_RATE_LIMIT = 60;
const WINDOW_MS = 60_000;

interface RateLimitResult {
  allowed: boolean;
  retryAfter: number;
}

let ratelimiter: Ratelimit | null = null;
let fallbackWarned = false;
const fallbackStore = new Map<string, { count: number; resetAt: number }>();

function getRatelimiter(): Ratelimit | null {
  if (ratelimiter) return ratelimiter;
  const restUrl = process.env.UPSTASH_REDIS_REST_URL;
  const restToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!restUrl || !restToken) return null;
  const redis = new Redis({ url: restUrl, token: restToken });
  ratelimiter = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(AUTH_RATE_LIMIT, "1 m"),
    prefix: "talentlink:rl",
  });
  return ratelimiter;
}

function fallbackLimit(key: string, limit: number): RateLimitResult {
  if (!fallbackWarned) {
    fallbackWarned = true;
    log.warn("rate_limit.fallback", { reason: "UPSTASH_REDIS_REST_URL not configured" });
  }
  const now = Date.now();
  const entry = fallbackStore.get(key);
  if (!entry || entry.resetAt < now) {
    fallbackStore.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return { allowed: true, retryAfter: 0 };
  }
  if (entry.count >= limit) {
    return { allowed: false, retryAfter: Math.ceil((entry.resetAt - now) / 1000) };
  }
  entry.count++;
  return { allowed: true, retryAfter: 0 };
}

export async function rateLimit(
  key: string,
  limit: number = AUTH_RATE_LIMIT,
  _windowMs: number = WINDOW_MS,
): Promise<RateLimitResult> {
  const limiter = getRatelimiter();
  if (!limiter) {
    return fallbackLimit(key, limit);
  }
  const { success, reset } = await limiter.limit(key, { rate: limit });
  if (success) {
    return { allowed: true, retryAfter: 0 };
  }
  return { allowed: false, retryAfter: Math.ceil(reset / 1000) };
}