import { getPool } from "../db";
import { log } from "../logger";
import { extract as extractResume } from "../resume/resume-parser";
import { createSignedUrl } from "../storage";

export interface ResumeParseJobRow {
  id: string;
  candidate_profile_id: string;
  storage_key: string;
  parse_state: string;
  parsed_data: Record<string, unknown> | null;
  error_message: string | null;
  created_at: Date;
  updated_at: Date;
}

export const resumeParseService = {
  async createJob(candidateProfileId: string, storageKey: string): Promise<ResumeParseJobRow> {
    const pool = await getPool();
    const rows = await pool.query<ResumeParseJobRow>(
      `INSERT INTO resume_parse_jobs (candidate_profile_id, storage_key, parse_state)
       VALUES ($1, $2, 'pending') RETURNING *`,
      [candidateProfileId, storageKey],
    );
    return rows[0];
  },

  async markProcessing(jobId: string): Promise<void> {
    const pool = await getPool();
    await pool.query(
      `UPDATE resume_parse_jobs SET parse_state = 'processing', updated_at = now() WHERE id = $1`,
      [jobId],
    );
  },

  async markProcessed(jobId: string, parsedData: Record<string, unknown>): Promise<void> {
    const pool = await getPool();
    await pool.query(
      `UPDATE resume_parse_jobs SET parse_state = 'processed', parsed_data = $2, updated_at = now() WHERE id = $1`,
      [jobId, JSON.stringify(parsedData)],
    );
  },

  async markFailed(jobId: string, errorMessage: string): Promise<void> {
    const pool = await getPool();
    await pool.query(
      `UPDATE resume_parse_jobs SET parse_state = 'failed', error_message = $2, updated_at = now() WHERE id = $1`,
      [jobId, errorMessage],
    );
  },

  async getJob(jobId: string): Promise<ResumeParseJobRow | null> {
    const pool = await getPool();
    const rows = await pool.query<ResumeParseJobRow>(
      `SELECT * FROM resume_parse_jobs WHERE id = $1`,
      [jobId],
    );
    return rows[0] ?? null;
  },

  async processPendingResumeJobs(): Promise<{ processed: number; failed: number }> {
    const pool = await getPool();
    const pending = await pool.query<ResumeParseJobRow>(
      `SELECT * FROM resume_parse_jobs WHERE parse_state = 'pending' ORDER BY created_at ASC LIMIT 10`,
    );

    let processed = 0;
    let failed = 0;

    for (const job of pending) {
      await this.markProcessing(job.id);
      try {
        const signedUrl = await createSignedUrl("resumes", job.storage_key, 60);
        const response = await fetch(signedUrl);
        if (!response.ok) {
          throw new Error(`storage_download_failed: ${response.status}`);
        }
        const bytes = Buffer.from(await response.arrayBuffer());
        const result = await extractResume(bytes, "application/pdf");
        if (result.ok) {
          await this.markProcessed(job.id, result.fields as unknown as Record<string, unknown>);
          processed++;
        } else {
          await this.markFailed(job.id, result.reason ?? "parse_failed");
          failed++;
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        await this.markFailed(job.id, message);
        failed++;
        log.warn("resume.parse.failed", { jobId: job.id, err: message });
      }
    }

    log.info("resume.parse.tick.completed", { processed, failed, total: pending.length });
    return { processed, failed };
  },
};