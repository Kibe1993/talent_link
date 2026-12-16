import { NextRequest, NextResponse } from "next/server";
import { requireCronSecret, withCronLock } from "@/lib/server/auth/require-cron";
import { getPool } from "@/lib/server/db";
import { log } from "@/lib/server/logger";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = requireCronSecret(request);
  if (!auth.ok) return auth.response;

  const result = await withCronLock("expire-jobs", async () => {
    const pool = await getPool();

    const expiredRows = await pool.query<{ id: string; has_pending: boolean }>(
      `WITH expired AS (
         UPDATE jobs SET status = 'closed'
         WHERE expires_at < now() AND status = 'open'
         RETURNING id
       )
       SELECT e.id,
         EXISTS(
           SELECT 1 FROM applications a
           WHERE a.job_id = e.id AND a.status = 'pending'
         ) AS has_pending
       FROM expired e`,
    );

    const withPending = expiredRows.filter((r) => r.has_pending).length;
    if (withPending > 0) {
      log.info("job.expired.with_applications", { count: withPending });
    }

    log.info("job.expired.completed", { updated: expiredRows.length });
    return { updated: expiredRows.length };
  });

  if ("skipped" in result) {
    return NextResponse.json({ skipped: true });
  }

  return NextResponse.json(result);
}