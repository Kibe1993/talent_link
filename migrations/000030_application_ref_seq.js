exports.up = async (pgm) => {
  await pgm.db.query(`
    CREATE SEQUENCE IF NOT EXISTS application_ref_seq AS bigint;

    SELECT setval('application_ref_seq',
      GREATEST(
        COALESCE((
          SELECT MAX(CAST(NULLIF(regexp_replace(application_reference, '\\D', '', 'g'), '') AS bigint))
          FROM applications
          WHERE application_reference IS NOT NULL
        ), 0),
        1
      )
    );
  `);
};

exports.down = async (pgm) => {
  await pgm.db.query(`DROP SEQUENCE IF EXISTS application_ref_seq;`);
};