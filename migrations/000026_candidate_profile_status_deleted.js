exports.up = async (pgm) => {
  await pgm.db.query(`
    ALTER TABLE candidate_profiles DROP CONSTRAINT IF EXISTS candidate_profiles_profile_status_check;
    ALTER TABLE candidate_profiles ADD CONSTRAINT candidate_profiles_profile_status_check
      CHECK (profile_status IN ('draft', 'published', 'pending-verification', 'verified', 'requires-attention', 'hidden-inactivity', 'deleted'));
  `);
};

exports.down = async (pgm) => {
  await pgm.db.query(`
    ALTER TABLE candidate_profiles DROP CONSTRAINT IF EXISTS candidate_profiles_profile_status_check;
    ALTER TABLE candidate_profiles ADD CONSTRAINT candidate_profiles_profile_status_check
      CHECK (profile_status IN ('draft', 'published', 'pending-verification', 'verified', 'requires-attention', 'hidden-inactivity'));
  `);
};