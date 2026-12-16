exports.up = async (pgm) => {
  await pgm.db.query(`
    CREATE INDEX IF NOT EXISTS profile_views_viewer_idx
      ON profile_views (viewer_id, viewer_role);

    CREATE INDEX IF NOT EXISTS user_roles_role_idx
      ON user_roles (role);

    CREATE INDEX IF NOT EXISTS entitlements_status_only_idx
      ON entitlements (status);
  `);

  try {
    await pgm.db.query(`CREATE EXTENSION IF NOT EXISTS pg_trgm`);
    await pgm.db.query(`
      CREATE INDEX IF NOT EXISTS candidate_profiles_name_trgm
        ON candidate_profiles USING gin (name gin_trgm_ops);
      CREATE INDEX IF NOT EXISTS employer_profiles_org_trgm
        ON employer_profiles USING gin (organization gin_trgm_ops);
    `);
  } catch {
    // pg_trgm extension may be restricted by Supabase plan.
    // Search behavior is unchanged — ILIKE falls back to sequential scan.
    // This is acceptable per spec §5.7.3 exception 1.
  }
};

exports.down = async (pgm) => {
  await pgm.db.query(`
    DROP INDEX IF EXISTS employer_profiles_org_trgm;
    DROP INDEX IF EXISTS candidate_profiles_name_trgm;
    DROP INDEX IF EXISTS entitlements_status_only_idx;
    DROP INDEX IF EXISTS user_roles_role_idx;
    DROP INDEX IF EXISTS profile_views_viewer_idx;
  `);
};