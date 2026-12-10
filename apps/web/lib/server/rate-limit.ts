import { getPool, classifyDbError } from "./db";
import { log } from "./logger";

export const AUTH_RATE_LIMIT = 30;
export const WEBHOOK_RATE_LIMIT = 60;
const WINDOW_MS = 60_000;

interface RateLimitResult {
  allowed: boolean;
  retryAfter: number;
}

interface BucketRow {
  count: number;
  reset_at: Date;
}

const fallbackStore = new Map<string, { count: number; resetAt: number }>();
let fallbackWarned = false;

function fallbackLimit(key: string, limit: number): RateLimitResult {
  if (!fallbackWarned) {
    fallbackWarned = true;
    log.warn("rate_limit.fallback", { reason: "database not available, using in-memory" });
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
  windowMs: number = WINDOW_MS,
): Promise<RateLimitResult> {
  const windowSeconds = Math.ceil(windowMs / 1000);
  try {
    const pool = await getPool();
    const result = await pool.query<BucketRow>(
      `INSERT INTO rate_limit_buckets (key, count, reset_at)
       VALUES ($1, 1, now() + make_interval(secs => $2))
       ON CONFLICT (key) DO UPDATE
       SET count = CASE
             WHEN rate_limit_buckets.reset_at < now() THEN 1
             ELSE rate_limit_buckets.count + 1
           END,
           reset_at = CASE
             WHEN rate_limit_buckets.reset_at < now() THEN now() + make_interval(secs => $2)
             ELSE rate_limit_buckets.reset_at
           END
       RETURNING count, reset_at`,
      [key, windowSeconds],
    );
    if (result.length === 0) {
      return fallbackLimit(key, limit);
    }
    const row = result[0];
    if (row.count > limit) {
      const retryAfter = Math.max(1, Math.ceil((row.reset_at.getTime() - Date.now()) / 1000));
      return { allowed: false, retryAfter };
    }
    return { allowed: true, retryAfter: 0 };
  } catch (err) {
    const failureCategory = classifyDbError(err);
    log.warn("rate_limit.db_error", {
      reason: "database query failed, using in-memory fallback",
      failureCategory,
    });
    return fallbackLimit(key, limit);
  }
}