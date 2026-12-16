import { NextRequest, NextResponse } from "next/server";
import { requireCronSecret, withCronLock } from "@/lib/server/auth/require-cron";
import { getPool } from "@/lib/server/db";
import { log } from "@/lib/server/logger";
import { notificationsService } from "@/lib/server/services/notifications.service";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = requireCronSecret(request);
  if (!auth.ok) return auth.response;

  const result = await withCronLock("verification-reminders", async () => {
    const pool = await getPool();
    const cycleStart = new Date();

    const pending = await pool.query<{
      id: string;
      candidate_id: string;
      recipient_id: string;
    }>(
      `SELECT v.id, v.candidate_id, u.id AS recipient_id
       FROM verifications v
       JOIN candidate_profiles cp ON v.candidate_id = cp.id
       JOIN users u ON cp.user_id = u.id
       WHERE v.status = 'pending'
         AND v.created_at < now() - interval '7 days'
         AND (v.last_reminder_at IS NULL OR v.last_reminder_at < $1)
       ORDER BY v.created_at ASC
       LIMIT 100`,
      [cycleStart],
    );

    let reminded = 0;
    for (const row of pending) {
      try {
        await notificationsService.notify({
          recipientId: row.recipient_id,
          type: "verification_approved" as never,
          title: "Verification reminder",
          body: "Your verification is still pending. Please check your documents.",
          entityType: "verification",
          entityId: row.id,
        });
        reminded++;
      } catch (err) {
        log.warn("verification.reminder.send_failed", {
          verificationId: row.id,
          err: err instanceof Error ? err.message : String(err),
        });
      }
    }

    if (pending.length > 0) {
      await pool.query(
        `UPDATE verifications SET last_reminder_at = now()
         WHERE id = ANY($1::uuid[])`,
        [pending.map((r) => r.id)],
      );
    }

    log.info("verification.reminder.sent", { reminded, total: pending.length });
    return { reminded };
  });

  if ("skipped" in result) {
    return NextResponse.json({ skipped: true });
  }

  return NextResponse.json(result);
}