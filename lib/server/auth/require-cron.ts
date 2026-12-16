import { NextRequest, NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "crypto";
import { getPool } from "../db";
import { log } from "../logger";

const LOCK_TTL_MINUTES = 5;

export type CronAuthResult = { ok: true } | { ok: false; response: NextResponse };

export function requireCronSecret(request: NextRequest): CronAuthResult {
  const expected = process.env.CRON_SECRET;
  if (!expected) {
    log.error("cron.secret.missing", {});
    return {
      ok: false,
      response: NextResponse.json(
        { type: "about:blank", title: "Forbidden", status: 403, detail: "Cron secret not configured." },
        { status: 403 },
      ),
    };
  }

  const authHeader = request.headers.get("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return {
      ok: false,
      response: NextResponse.json(
        { type: "about:blank", title: "Forbidden", status: 403, detail: "Missing or invalid authorization." },
        { status: 403 },
      ),
    };
  }

  const provided = authHeader.slice(7);
  const expectedBuffer = Buffer.from(expected);
  const providedBuffer = Buffer.from(provided);

  if (expectedBuffer.length !== providedBuffer.length) {
    return {
      ok: false,
      response: NextResponse.json(
        { type: "about:blank", title: "Forbidden", status: 403, detail: "Invalid credentials." },
        { status: 403 },
      ),
    };
  }

  if (!timingSafeEqual(expectedBuffer, providedBuffer)) {
    return {
      ok: false,
      response: NextResponse.json(
        { type: "about:blank", title: "Forbidden", status: 403, detail: "Invalid credentials." },
        { status: 403 },
      ),
    };
  }

  return { ok: true };
}

export async function acquireCronLock(jobName: string): Promise<{ acquired: true; lockedAt: Date } | { acquired: false }> {
  try {
    const pool = await getPool();
    const rows = await pool.query<{ locked_at: Date }>(
      `INSERT INTO cron_locks (job_name, locked_at, expires_at)
       VALUES ($1, now(), now() + make_interval(mins => $2))
       ON CONFLICT (job_name) DO NOTHING
       RETURNING locked_at`,
      [jobName, LOCK_TTL_MINUTES],
    );
    if (rows.length === 0) {
      log.info("cron.overlap_skipped", { jobName });
      return { acquired: false };
    }
    return { acquired: true, lockedAt: rows[0].locked_at };
  } catch (err) {
    log.warn("cron.lock.acquire_failed", {
      jobName,
      err: err instanceof Error ? err.message : String(err),
    });
    return { acquired: false };
  }
}

export async function releaseCronLock(jobName: string, lockedAt: Date): Promise<void> {
  try {
    const pool = await getPool();
    await pool.query(
      `DELETE FROM cron_locks WHERE job_name = $1 AND locked_at = $2`,
      [jobName, lockedAt],
    );
  } catch (err) {
    log.warn("cron.lock.release_failed", {
      jobName,
      err: err instanceof Error ? err.message : String(err),
    });
  }
}

export async function withCronLock<T>(
  jobName: string,
  fn: () => Promise<T>,
): Promise<T | { skipped: true }> {
  const lock = await acquireCronLock(jobName);
  if (!lock.acquired) {
    return { skipped: true };
  }
  try {
    return await fn();
  } finally {
    await releaseCronLock(jobName, lock.lockedAt);
  }
}