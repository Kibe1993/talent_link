// Pure inspection migration — verifies no duplicate clerk_user_id, no duplicate
// active email, and no orphaned profile rows exist before proceeding with the
// registration identity-separation refactor. Halts deployment if conflicts are
// found so they can be reconciled manually. No schema changes; nothing to revert.

exports.up = async (pgm) => {
  const dupClerkIds = await pgm.db.query(`
    SELECT clerk_user_id, count(*) AS cnt, array_agg(id) AS ids
    FROM users
    GROUP BY clerk_user_id
    HAVING count(*) > 1
  `);
  if (dupClerkIds.rows.length > 0) {
    const r = dupClerkIds.rows[0];
    throw new Error(`Duplicate clerk_user_id detected: ${r.clerk_user_id} ids=${JSON.stringify(r.ids)}`);
  }

  const dupEmails = await pgm.db.query(`
    SELECT email, count(*) AS cnt, array_agg(id) AS ids
    FROM users
    WHERE email IS NOT NULL AND status = 'active'
    GROUP BY email
    HAVING count(*) > 1
  `);
  if (dupEmails.rows.length > 0) {
    const r = dupEmails.rows[0];
    throw new Error(`Duplicate active email detected: ${r.email} ids=${JSON.stringify(r.ids)}`);
  }

  const orphanedCandidates = await pgm.db.query(`
    SELECT cp.id, cp.user_id
    FROM candidate_profiles cp
    LEFT JOIN users u ON cp.user_id = u.id
    WHERE u.id IS NULL
  `);
  if (orphanedCandidates.rows.length > 0) {
    const r = orphanedCandidates.rows[0];
    throw new Error(`Orphaned candidate_profile: id=${r.id} user_id=${r.user_id}`);
  }

  const orphanedEmployers = await pgm.db.query(`
    SELECT ep.id, ep.user_id
    FROM employer_profiles ep
    LEFT JOIN users u ON ep.user_id = u.id
    WHERE u.id IS NULL
  `);
  if (orphanedEmployers.rows.length > 0) {
    const r = orphanedEmployers.rows[0];
    throw new Error(`Orphaned employer_profile: id=${r.id} user_id=${r.user_id}`);
  }
};

// No down migration — this is a pure inspection with no schema side effects.