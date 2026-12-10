import { getPool } from "../lib/server/db";

const ORPHANED_TABLES = [
  { name: "legacy_id_map", disposition: "drop if empty" },
  { name: "candidate_drafts", disposition: "keep (used by candidateProfilesRepository.upsertDraft)" },
  { name: "screening_payments", disposition: "keep (used by screeningPaymentsService)" },
  { name: "candidate_documents", disposition: "keep (used by uploads module)" },
  { name: "candidate_videos", disposition: "keep (used by candidateVideosService)" },
  { name: "notifications", disposition: "keep (used by notificationsService)" },
];

async function main(): Promise<void> {
  console.log("=== Orphaned Tables Verification ===\n");

  const pool = await getPool();
  const results: { table: string; count: number; disposition: string }[] = [];

  for (const { name, disposition } of ORPHANED_TABLES) {
    try {
      const rows = await pool.query<{ count: bigint }>(
        `SELECT count(*)::bigint FROM ${name}`,
      );
      const count = Number(rows[0].count);
      results.push({ table: name, count, disposition });
      console.log(`  ${name}: ${count} rows — ${disposition}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.log(`  ${name}: ERROR — ${message}`);
      results.push({ table: name, count: -1, disposition });
    }
  }

  console.log("\n=== Summary ===");
  const toDrop = results.filter((r) => r.disposition.startsWith("drop") && r.count === 0);
  const toBackup = results.filter((r) => r.disposition.startsWith("drop") && r.count > 0);
  const toKeep = results.filter((r) => r.disposition.startsWith("keep"));

  console.log(`  Drop (empty): ${toDrop.map((r) => r.table).join(", ") || "none"}`);
  console.log(`  Backup before drop (non-empty): ${toBackup.map((r) => r.table).join(", ") || "none"}`);
  console.log(`  Keep (in use): ${toKeep.map((r) => r.table).join(", ")}`);

  if (toBackup.length > 0) {
    console.log("\n⚠️  Some tables marked for drop are non-empty. Back up before dropping!");
    process.exitCode = 1;
  } else {
    console.log("\n✓ Safe to proceed with drop migration for empty tables.");
  }
}

main().catch((err) => {
  console.error("Fatal:", err);
  process.exit(1);
});