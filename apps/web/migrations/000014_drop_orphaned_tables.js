exports.up = async (pgm) => {
  const legacyRows = await pgm.db.query(
    `SELECT count(*)::bigint AS count FROM legacy_id_map`,
  );
  const legacyCount = Number(legacyRows[0].count);

  if (legacyCount > 0) {
    throw new Error(
      `legacy_id_map has ${legacyCount} rows. Back up before dropping. Run scripts/verify-orphaned-tables.ts first.`,
    );
  }

  await pgm.db.query(`DROP TABLE IF EXISTS legacy_id_map CASCADE`);
};

exports.down = async (pgm) => {
  await pgm.db.query(`
    CREATE TABLE IF NOT EXISTS legacy_id_map (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      legacy_id text NOT NULL,
      new_id uuid NOT NULL,
      entity_type text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    );
  `);
};