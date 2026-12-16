import { getPool, type TransactionClient, type QueryResult } from "../db";
import type { NotificationPreferences } from "@/lib/candidate-settings/types";

export interface CandidateProfileRow {
  id: string;
  user_id: string;
  county_id: string | null;
  industry_id: string | null;
  occupation_id: string | null;
  name: string;
  headline: string;
  field: string;
  qualification: string;
  years: number;
  availability: string;
  rate_label: string;
  bio: string;
  skills: string[];
  phone: string;
  email: string;
  profile_status: string;
  visibility: string;
  verification_status: string;
  premium_category: string;
  profile_completion: number;
  details: Record<string, unknown> | null;
  last_updated_at: Date;
  created_at: Date;
  updated_at: Date;
  search_tsv: unknown;
  photo_cloudinary_url?: string | null;
}

export interface CandidateDraftRow {
  id: string;
  user_id: string;
  step: number;
  data: Record<string, unknown>;
  updated_at: Date;
}

export interface CandidateDocumentRow {
  id: string;
  candidate_profile_id: string;
  kind: string;
  storage_key: string | null;
  original_filename: string | null;
  mime_type: string;
  size_bytes: number;
  acl: string;
  cloudinary_public_id: string | null;
  cloudinary_url: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface CandidateVideoRow {
  id: string;
  candidate_profile_id: string;
  kind: string;
  storage_key: string | null;
  language: string;
  duration_seconds: number | null;
  size_bytes: number;
  cloudinary_public_id: string | null;
  cloudinary_url: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface IndustryRow {
  id: string;
  slug: string;
  name: string;
  created_at: Date;
}

export interface OccupationRow {
  id: string;
  industry_id: string;
  slug: string;
  name: string;
  created_at: Date;
}

export interface AdminCandidateListRow {
  id: string;
  clerk_user_id: string;
  email: string | null;
  status: string;
  created_at: Date;
  name: string | null;
  headline: string | null;
  verification_status: string | null;
  profile_completion: number | null;
}

export interface AdminCandidateDetailRow {
  id: string;
  clerk_user_id: string;
  email: string | null;
  status: string;
  created_at: Date;
  profile_id: string | null;
  name: string | null;
  headline: string | null;
  bio: string | null;
  verification_status: string | null;
  profile_completion: number | null;
  profile_status: string | null;
  county_id: string | null;
  phone: string | null;
}

export interface SearchFilters {
  query: string | null;
  countyId: string | null;
  industryId: string | null;
  occupationId: string | null;
  field: string | null;
  qualification: string | null;
  availability: string | null;
}

async function query<T>(tx: TransactionClient | null, text: string, params: unknown[]): Promise<QueryResult<T>> {
  if (tx) return tx.query<T>(text, params);
  return (await getPool()).query<T>(text, params);
}

export const candidateProfilesRepository = {
  async findByUserId(userId: string): Promise<CandidateProfileRow | null> {
    const rows = await (await getPool()).query<CandidateProfileRow>(
      `SELECT *,
        (SELECT cd.cloudinary_url FROM candidate_documents cd
         WHERE cd.candidate_profile_id = candidate_profiles.id AND cd.kind = 'photo'
         ORDER BY cd.created_at DESC LIMIT 1) AS photo_cloudinary_url
       FROM candidate_profiles WHERE user_id = $1`,
      [userId],
    );
    return rows[0] ?? null;
  },

  async findById(id: string): Promise<CandidateProfileRow | null> {
    const rows = await (await getPool()).query<CandidateProfileRow>(
      `SELECT *,
        (SELECT cd.cloudinary_url FROM candidate_documents cd
         WHERE cd.candidate_profile_id = candidate_profiles.id AND cd.kind = 'photo'
         ORDER BY cd.created_at DESC LIMIT 1) AS photo_cloudinary_url
       FROM candidate_profiles WHERE id = $1`,
      [id],
    );
    return rows[0] ?? null;
  },

  async listPublished(limit: number, offset: number): Promise<CandidateProfileRow[]> {
    return (await getPool()).query<CandidateProfileRow>(
      `SELECT * FROM candidate_profiles
       WHERE profile_status = 'published'
         AND visibility = 'visible'
         AND last_updated_at > now() - interval '90 days'
       ORDER BY last_updated_at DESC
       LIMIT $1 OFFSET $2`,
      [limit, offset],
    );
  },

  async search(filters: SearchFilters, limit: number, offset: number): Promise<CandidateProfileRow[]> {
    return (await getPool()).query<CandidateProfileRow>(
      `SELECT cp.*,
        (SELECT cd.cloudinary_url FROM candidate_documents cd
         WHERE cd.candidate_profile_id = cp.id AND cd.kind = 'photo'
         ORDER BY cd.created_at DESC LIMIT 1) AS photo_cloudinary_url
       FROM candidate_profiles cp
       JOIN users u ON cp.user_id = u.id
       WHERE cp.profile_status = 'published'
         AND cp.visibility = 'visible'
         AND cp.last_updated_at > now() - interval '90 days'
         AND u.status != 'deleted'
         AND ($1::text IS NULL OR cp.search_tsv @@ plainto_tsquery('english', $1))
         AND ($2::uuid IS NULL OR cp.county_id = $2)
         AND ($3::uuid IS NULL OR cp.industry_id = $3)
         AND ($4::uuid IS NULL OR cp.occupation_id = $4)
         AND ($5::text IS NULL OR cp.field = $5)
         AND ($6::text IS NULL OR cp.qualification = $6)
         AND ($7::text IS NULL OR cp.availability = $7)
       ORDER BY cp.last_updated_at DESC
       LIMIT $8 OFFSET $9`,
      [filters.query, filters.countyId, filters.industryId, filters.occupationId, filters.field, filters.qualification, filters.availability, limit, offset],
    );
  },

  async upsert(tx: TransactionClient | null, profile: {
    userId: string; countyId: string | null; industryId: string | null; occupationId: string | null;
    name: string; headline: string; field: string; qualification: string; years: number;
    availability: string; rateLabel: string; bio: string; skills: string[]; phone: string; email: string;
    profileStatus: string; visibility: string; details: Record<string, unknown> | null;
  }): Promise<CandidateProfileRow> {
    const rows = await query<CandidateProfileRow>(
      tx,
      `INSERT INTO candidate_profiles (
          user_id, county_id, industry_id, occupation_id,
          name, headline, field, qualification, years, availability, rate_label, bio, skills, phone, email,
          profile_status, visibility, details, last_updated_at, updated_at
      ) VALUES (
          $1, $2, $3, $4,
          $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15,
          $16, $17, $18, now(), now()
      )
      ON CONFLICT (user_id) DO UPDATE SET
          county_id = EXCLUDED.county_id,
          industry_id = EXCLUDED.industry_id,
          occupation_id = EXCLUDED.occupation_id,
          name = EXCLUDED.name,
          headline = EXCLUDED.headline,
          field = EXCLUDED.field,
          qualification = EXCLUDED.qualification,
          years = EXCLUDED.years,
          availability = EXCLUDED.availability,
          rate_label = EXCLUDED.rate_label,
          bio = EXCLUDED.bio,
          skills = EXCLUDED.skills,
          phone = EXCLUDED.phone,
          email = EXCLUDED.email,
          profile_status = EXCLUDED.profile_status,
          visibility = EXCLUDED.visibility,
          details = EXCLUDED.details,
          last_updated_at = now(),
          updated_at = now()
      WHERE candidate_profiles.profile_status NOT IN ('deleted')
      RETURNING *`,
      [
        profile.userId, profile.countyId, profile.industryId, profile.occupationId,
        profile.name, profile.headline, profile.field, profile.qualification, profile.years,
        profile.availability, profile.rateLabel, profile.bio, profile.skills, profile.phone, profile.email,
        profile.profileStatus, profile.visibility, profile.details,
      ],
    );
    return rows[0];
  },

  async updateVisibility(tx: TransactionClient | null, userId: string, visibility: string): Promise<CandidateProfileRow> {
    const rows = await query<CandidateProfileRow>(
      tx,
      `UPDATE candidate_profiles SET visibility = $2, updated_at = now() WHERE user_id = $1 RETURNING *`,
      [userId, visibility],
    );
    return rows[0];
  },

  async updateStatus(tx: TransactionClient | null, id: string, profileStatus: string, verificationStatus: string): Promise<CandidateProfileRow> {
    const rows = await query<CandidateProfileRow>(
      tx,
      `UPDATE candidate_profiles SET profile_status = $2, verification_status = $3, updated_at = now() WHERE id = $1 RETURNING *`,
      [id, profileStatus, verificationStatus],
    );
    return rows[0];
  },

  async updateCompletion(tx: TransactionClient | null, id: string, completion: number): Promise<CandidateProfileRow> {
    const rows = await query<CandidateProfileRow>(
      tx,
      `UPDATE candidate_profiles SET profile_completion = $2, updated_at = now() WHERE id = $1 RETURNING *`,
      [id, completion],
    );
    return rows[0];
  },

  /**
   * Atomically merge `notificationPreferences` into the `details` JSONB column
   * without clobbering sibling keys (e.g., onboarding metadata). Single statement;
   * `jsonb_set` with `create_missing = true` creates the key when absent.
   */
  async updateNotificationPreferences(profileId: string, prefs: NotificationPreferences): Promise<CandidateProfileRow> {
    const rows = await (await getPool()).query<CandidateProfileRow>(
      `UPDATE candidate_profiles SET details = jsonb_set(COALESCE(details, '{}'::jsonb), '{notificationPreferences}', $2::jsonb, true), last_updated_at = now(), updated_at = now() WHERE id = $1 RETURNING *`,
      [profileId, JSON.stringify(prefs)],
    );
    return rows[0];
  },

  async upsertDraft(userId: string, step: number, data: Record<string, unknown>): Promise<CandidateDraftRow> {
    const rows = await (await getPool()).query<CandidateDraftRow>(
      `INSERT INTO candidate_drafts (user_id, step, data, updated_at) VALUES ($1, $2, $3, now())
       ON CONFLICT (user_id, step) DO UPDATE SET data = EXCLUDED.data, updated_at = now() RETURNING *`,
      [userId, step, data],
    );
    return rows[0];
  },

  async getDrafts(userId: string): Promise<CandidateDraftRow[]> {
    return (await getPool()).query<CandidateDraftRow>(
      `SELECT * FROM candidate_drafts WHERE user_id = $1 ORDER BY step ASC`,
      [userId],
    );
  },

  async deleteDrafts(userId: string): Promise<void> {
    await (await getPool()).query(`DELETE FROM candidate_drafts WHERE user_id = $1`, [userId]);
  },

  async listDocuments(profileId: string, limit = 50, offset = 0): Promise<CandidateDocumentRow[]> {
    return (await getPool()).query<CandidateDocumentRow>(
      `SELECT * FROM candidate_documents WHERE candidate_profile_id = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
      [profileId, limit, offset],
    );
  },

  async findPrimaryResume(profileId: string): Promise<CandidateDocumentRow | null> {
    const rows = await (await getPool()).query<CandidateDocumentRow>(
      `SELECT * FROM candidate_documents
       WHERE candidate_profile_id = $1 AND kind = 'resume'
       ORDER BY created_at DESC LIMIT 1`,
      [profileId],
    );
    return rows[0] ?? null;
  },

  async updateDetails(profileId: string, updates: {
    name?: string;
    headline?: string;
    phone?: string;
    bio?: string;
    years?: number;
    skills?: string[];
    field?: string;
    qualification?: string;
    availability?: string;
    rateLabel?: string;
    countyId?: string | null;
    industryId?: string | null;
    occupationId?: string | null;
    details?: Record<string, unknown> | null;
  }): Promise<CandidateProfileRow> {
    const setClauses: string[] = [];
    const params: unknown[] = [];
    let paramIndex = 1;

    const addField = (column: string, value: unknown) => {
      setClauses.push(`${column} = $${paramIndex}`);
      params.push(value);
      paramIndex += 1;
    };

    if (updates.name !== undefined) addField("name", updates.name);
    if (updates.headline !== undefined) addField("headline", updates.headline);
    if (updates.phone !== undefined) addField("phone", updates.phone);
    if (updates.bio !== undefined) addField("bio", updates.bio);
    if (updates.years !== undefined) addField("years", updates.years);
    if (updates.skills !== undefined) addField("skills", updates.skills);
    if (updates.field !== undefined) addField("field", updates.field);
    if (updates.qualification !== undefined) addField("qualification", updates.qualification);
    if (updates.availability !== undefined) addField("availability", updates.availability);
    if (updates.rateLabel !== undefined) addField("rate_label", updates.rateLabel);
    if (updates.countyId !== undefined) addField("county_id", updates.countyId);
    if (updates.industryId !== undefined) addField("industry_id", updates.industryId);
    if (updates.occupationId !== undefined) addField("occupation_id", updates.occupationId);
    if (updates.details !== undefined) addField("details", updates.details);

    setClauses.push(`last_updated_at = now()`);
    setClauses.push(`updated_at = now()`);

    params.push(profileId);

    const sql = "UPDATE candidate_profiles SET " + setClauses.join(", ") + " WHERE id = $" + paramIndex + " RETURNING *";
    const rows = await (await getPool()).query<CandidateProfileRow>(sql, params);
    return rows[0];
  },

  async createDocument(doc: {
    profileId: string; kind: string; storageKey: string | null; originalFilename: string | null;
    mimeType: string; sizeBytes: number; acl: string;
    cloudinaryPublicId?: string | null; cloudinaryUrl?: string | null;
  }): Promise<CandidateDocumentRow> {
    const rows = await (await getPool()).query<CandidateDocumentRow>(
      `INSERT INTO candidate_documents (candidate_profile_id, kind, storage_key, original_filename, mime_type, size_bytes, acl, cloudinary_public_id, cloudinary_url)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [doc.profileId, doc.kind, doc.storageKey, doc.originalFilename, doc.mimeType, doc.sizeBytes, doc.acl, doc.cloudinaryPublicId ?? null, doc.cloudinaryUrl ?? null],
    );
    return rows[0];
  },

  async deleteDocument(id: string, profileId: string): Promise<void> {
    await (await getPool()).query(
      `DELETE FROM candidate_documents WHERE id = $1 AND candidate_profile_id = $2`,
      [id, profileId],
    );
  },

  async listVideos(profileId: string, limit = 50, offset = 0): Promise<CandidateVideoRow[]> {
    return (await getPool()).query<CandidateVideoRow>(
      `SELECT * FROM candidate_videos WHERE candidate_profile_id = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
      [profileId, limit, offset],
    );
  },

  async createVideo(video: {
    profileId: string; kind: string; storageKey: string | null; language: string;
    durationSeconds: number | null; sizeBytes: number;
    cloudinaryPublicId?: string | null; cloudinaryUrl?: string | null;
  }): Promise<CandidateVideoRow> {
    const rows = await (await getPool()).query<CandidateVideoRow>(
      `INSERT INTO candidate_videos (candidate_profile_id, kind, storage_key, language, duration_seconds, size_bytes, cloudinary_public_id, cloudinary_url)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [video.profileId, video.kind, video.storageKey, video.language, video.durationSeconds, video.sizeBytes, video.cloudinaryPublicId ?? null, video.cloudinaryUrl ?? null],
    );
    return rows[0];
  },

  async deleteVideo(id: string, profileId: string): Promise<void> {
    await (await getPool()).query(
      `DELETE FROM candidate_videos WHERE id = $1 AND candidate_profile_id = $2`,
      [id, profileId],
    );
  },

  async createVideoAuthorization(profileId: string, kind: string, language: string, publicId: string): Promise<CandidateVideoRow> {
    const rows = await (await getPool()).query<CandidateVideoRow>(
      `INSERT INTO candidate_videos (candidate_profile_id, kind, language, cloudinary_public_id, parse_state, upload_authorized_at)
       VALUES ($1, $2, $3, $4, 'pending_upload', now()) RETURNING *`,
      [profileId, kind, language, publicId],
    );
    return rows[0];
  },

  async findVideoById(id: string): Promise<CandidateVideoRow | null> {
    const rows = await (await getPool()).query<CandidateVideoRow>(
      `SELECT * FROM candidate_videos WHERE id = $1`,
      [id],
    );
    return rows[0] ?? null;
  },

  async completeVideoUpload(id: string, profileId: string, cloudinaryUrl: string, sizeBytes: number, durationSeconds: number | null): Promise<CandidateVideoRow | null> {
    const rows = await (await getPool()).query<CandidateVideoRow>(
      `UPDATE candidate_videos
       SET cloudinary_url = $3, size_bytes = $4, duration_seconds = $5, parse_state = 'uploaded', updated_at = now()
       WHERE id = $1 AND candidate_profile_id = $2 AND parse_state = 'pending_upload'
       RETURNING *`,
      [id, profileId, cloudinaryUrl, sizeBytes, durationSeconds],
    );
    return rows[0] ?? null;
  },

  async listIndustries(): Promise<IndustryRow[]> {
    return (await getPool()).query<IndustryRow>(`SELECT * FROM industries ORDER BY name ASC`);
  },

  async listOccupationsByIndustry(industryId: string): Promise<OccupationRow[]> {
    return (await getPool()).query<OccupationRow>(
      `SELECT * FROM occupations WHERE industry_id = $1 ORDER BY name ASC`,
      [industryId],
    );
  },

  async listAllOccupations(): Promise<OccupationRow[]> {
    return (await getPool()).query<OccupationRow>(`SELECT * FROM occupations ORDER BY name ASC`);
  },

  async countShortlisted(candidateId: string): Promise<number> {
    const rows = await (await getPool()).query<{ count: bigint }>(
      `SELECT count(DISTINCT employer_id) FROM saved_candidates WHERE candidate_id = $1`,
      [candidateId],
    );
    return Number(rows[0].count);
  },

  async softDeleteByUserId(tx: TransactionClient | null, userId: string): Promise<void> {
    await query(
      tx,
      `UPDATE candidate_profiles SET profile_status = 'deleted', visibility = 'hidden', updated_at = now() WHERE user_id = $1`,
      [userId],
    );
  },

  async listForAdmin(search: string, verificationStatus: string, status: string, limit: number, offset: number): Promise<AdminCandidateListRow[]> {
    return (await getPool()).query<AdminCandidateListRow>(
      `SELECT u.id, u.clerk_user_id, u.email, u.status, u.created_at,
              cp.name, cp.headline, cp.verification_status, cp.profile_completion
       FROM users u
       JOIN user_roles ur ON ur.user_id = u.id
       LEFT JOIN candidate_profiles cp ON cp.user_id = u.id
       WHERE ur.role = 'candidate' AND u.status != 'deleted'
       AND ($1::text = '' OR cp.name ILIKE '%' || $1 || '%')
       AND ($2::text = '' OR cp.verification_status = $2)
       AND ($3::text = '' OR u.status = $3)
       ORDER BY u.created_at DESC
       LIMIT $4 OFFSET $5`,
      [search, verificationStatus, status, limit, offset],
    );
  },

  async countForAdmin(search: string, verificationStatus: string, status: string): Promise<number> {
    const rows = await (await getPool()).query<{ count: bigint }>(
      `SELECT count(*)::bigint
       FROM users u
       JOIN user_roles ur ON ur.user_id = u.id
       LEFT JOIN candidate_profiles cp ON cp.user_id = u.id
       WHERE ur.role = 'candidate' AND u.status != 'deleted'
       AND ($1::text = '' OR cp.name ILIKE '%' || $1 || '%')
       AND ($2::text = '' OR cp.verification_status = $2)
       AND ($3::text = '' OR u.status = $3)`,
      [search, verificationStatus, status],
    );
    return Number(rows[0].count);
  },

  async getDetailForAdmin(id: string): Promise<AdminCandidateDetailRow | null> {
    const rows = await (await getPool()).query<AdminCandidateDetailRow>(
      `SELECT u.id, u.clerk_user_id, u.email, u.status, u.created_at,
              cp.id AS profile_id, cp.name, cp.headline, cp.bio, cp.verification_status,
              cp.profile_completion, cp.profile_status, cp.county_id, cp.phone
       FROM users u
       JOIN user_roles ur ON ur.user_id = u.id
       LEFT JOIN candidate_profiles cp ON cp.user_id = u.id
       WHERE ur.role = 'candidate' AND u.id = $1 AND u.status != 'deleted'`,
      [id],
    );
    return rows[0] ?? null;
  },
};