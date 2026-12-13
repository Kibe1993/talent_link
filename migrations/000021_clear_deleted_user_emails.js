exports.up = async (pgm) => {
  await pgm.db.query(`
    UPDATE users SET email = NULL, updated_at = now()
    WHERE status = 'deleted' AND email IS NOT NULL;
  `);
};

exports.down = async () => {};