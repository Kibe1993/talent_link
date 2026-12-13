exports.up = async (pgm) => {
  await pgm.db.query(`
    INSERT INTO storage.buckets (id, name, public)
    VALUES ('resumes', 'resumes', false)
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO storage.buckets (id, name, public)
    VALUES ('candidate-photos', 'candidate-photos', true)
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO storage.buckets (id, name, public)
    VALUES ('certificates', 'certificates', false)
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO storage.buckets (id, name, public)
    VALUES ('national-ids', 'national-ids', false)
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO storage.buckets (id, name, public)
    VALUES ('videos', 'videos', false)
    ON CONFLICT (id) DO NOTHING;
  `);

  await pgm.db.query(`
    CREATE POLICY IF NOT EXISTS "candidates_crud_own_folder"
      ON storage.objects FOR ALL
      USING (
        bucket_id IN ('resumes', 'candidate-photos', 'certificates', 'national-ids', 'videos')
        AND (storage.foldername(name))[1] = auth.uid()::text
      )
      WITH CHECK (
        bucket_id IN ('resumes', 'candidate-photos', 'certificates', 'national-ids', 'videos')
        AND (storage.foldername(name))[1] = auth.uid()::text
      );
  `);

  await pgm.db.query(`
    CREATE POLICY IF NOT EXISTS "employers_read_photos"
      ON storage.objects FOR SELECT
      USING (bucket_id = 'candidate-photos');
  `);

  await pgm.db.query(`
    CREATE POLICY IF NOT EXISTS "admins_read_all"
      ON storage.objects FOR SELECT
      USING (
        EXISTS (
          SELECT 1 FROM user_roles ur
          WHERE ur.user_id = auth.uid() AND ur.role = 'admin'
        )
      );
  `);
};

exports.down = async (pgm) => {
  await pgm.db.query(`
    DROP POLICY IF EXISTS "admins_read_all" ON storage.objects;
    DROP POLICY IF EXISTS "employers_read_photos" ON storage.objects;
    DROP POLICY IF EXISTS "candidates_crud_own_folder" ON storage.objects;
  `);

  await pgm.db.query(`
    DELETE FROM storage.buckets WHERE id IN ('resumes', 'candidate-photos', 'certificates', 'national-ids', 'videos');
  `);
};