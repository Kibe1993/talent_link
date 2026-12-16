import { NextRequest, NextResponse } from "next/server";
import { requireCronSecret, withCronLock } from "@/lib/server/auth/require-cron";
import { getPool } from "@/lib/server/db";
import { log } from "@/lib/server/logger";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = requireCronSecret(request);
  if (!auth.ok) return auth.response;

  const result = await withCronLock("stale-profiles", async () => {
    const pool = await getPool();

    const staleRows = await pool.query<{ count: bigint }>(
      `UPDATE candidate_profiles
       SET profile_status = 'hidden-inactivity'
       WHERE last_updated_at < now() - interval '90 days'
         AND profile_status NOT IN ('hidden-inactivity', 'deleted')
       RETURNING id`,
    );
    const staleCount = staleRows.length;

    const abandonedVideos = await pool.query<{ id: string }>(
      `DELETE FROM candidate_videos
       WHERE parse_state = 'pending_upload'
         AND upload_authorized_at < now() - interval '1 hour'
       RETURNING id`,
    );
    const abandonedCount = abandonedVideos.length;

    log.info("cleanup.stale.completed", { staleCount, abandonedCount });
    return { updated: staleCount, abandonedVideos: abandonedCount };
  });

  if ("skipped" in result) {
    return NextResponse.json({ skipped: true });
  }

  return NextResponse.json(result);
}