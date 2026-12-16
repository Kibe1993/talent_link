exports.up = async (pgm) => {
  await pgm.db.query(`
    UPDATE candidate_documents SET kind = 'resume' WHERE kind = 'cv';

    ALTER TABLE candidate_documents DROP CONSTRAINT IF EXISTS candidate_documents_kind_check;
    ALTER TABLE candidate_documents ADD CONSTRAINT candidate_documents_kind_check
      CHECK (kind IN ('resume', 'cv', 'certificate', 'portfolio', 'national-id', 'photo'));
  `);
};

exports.down = async (pgm) => {
  await pgm.db.query(`
    UPDATE candidate_documents SET kind = 'cv' WHERE kind = 'resume';

    ALTER TABLE candidate_documents DROP CONSTRAINT IF EXISTS candidate_documents_kind_check;
    ALTER TABLE candidate_documents ADD CONSTRAINT candidate_documents_kind_check
      CHECK (kind IN ('cv', 'certificate', 'portfolio', 'national-id', 'photo'));
  `);
};