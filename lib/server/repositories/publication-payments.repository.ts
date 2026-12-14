import { getPool, type TransactionClient, type QueryResult } from "../db";

export type PublicationPaymentStatus = "pending" | "paid" | "failed";
export type PublicationPaymentProvider = "mpesa" | "paypal";

export interface PublicationPaymentRow {
  id: string;
  candidate_profile_id: string;
  package_id: string | null;
  provider: PublicationPaymentProvider;
  provider_ref: string;
  status: PublicationPaymentStatus;
  amount_cents: number;
  currency: string;
  phone: string | null;
  checkout_url: string | null;
  paid_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

async function query<T>(
  tx: TransactionClient | null,
  text: string,
  params: unknown[],
): Promise<QueryResult<T>> {
  if (tx) return tx.query<T>(text, params);
  return (await getPool()).query<T>(text, params);
}

export const publicationPaymentsRepository = {
  async create(input: {
    candidateProfileId: string;
    packageId: string | null;
    provider: PublicationPaymentProvider;
    providerRef: string;
    amountCents: number;
    currency: string;
    phone: string | null;
    checkoutUrl: string | null;
  }): Promise<PublicationPaymentRow> {
    const rows = await query<PublicationPaymentRow>(
      null,
      `INSERT INTO candidate_publication_payments (
         candidate_profile_id, package_id, provider, provider_ref, status,
         amount_cents, currency, phone, checkout_url
       ) VALUES ($1, $2, $3, $4, 'pending', $5, $6, $7, $8) RETURNING *`,
      [
        input.candidateProfileId,
        input.packageId,
        input.provider,
        input.providerRef,
        input.amountCents,
        input.currency,
        input.phone,
        input.checkoutUrl,
      ],
    );
    return rows[0];
  },

  async findById(id: string): Promise<PublicationPaymentRow | null> {
    const rows = await query<PublicationPaymentRow>(
      null,
      `SELECT * FROM candidate_publication_payments WHERE id = $1`,
      [id],
    );
    return rows[0] ?? null;
  },

  async findByProviderRef(providerRef: string): Promise<PublicationPaymentRow | null> {
    const rows = await query<PublicationPaymentRow>(
      null,
      `SELECT * FROM candidate_publication_payments WHERE provider_ref = $1`,
      [providerRef],
    );
    return rows[0] ?? null;
  },

  async findActivePendingByProfile(candidateProfileId: string): Promise<PublicationPaymentRow | null> {
    const rows = await query<PublicationPaymentRow>(
      null,
      `SELECT * FROM candidate_publication_payments
       WHERE candidate_profile_id = $1 AND status = 'pending'
       ORDER BY created_at DESC LIMIT 1`,
      [candidateProfileId],
    );
    return rows[0] ?? null;
  },

  async findPaidByProfile(candidateProfileId: string): Promise<PublicationPaymentRow | null> {
    const rows = await query<PublicationPaymentRow>(
      null,
      `SELECT * FROM candidate_publication_payments
       WHERE candidate_profile_id = $1 AND status = 'paid' LIMIT 1`,
      [candidateProfileId],
    );
    return rows[0] ?? null;
  },

  async lockByProviderRef(
    tx: TransactionClient,
    providerRef: string,
  ): Promise<PublicationPaymentRow | null> {
    const rows = await tx.query<PublicationPaymentRow>(
      `SELECT * FROM candidate_publication_payments
       WHERE provider_ref = $1 AND status = 'pending' FOR UPDATE`,
      [providerRef],
    );
    return rows[0] ?? null;
  },

  async settlePaid(
    tx: TransactionClient,
    id: string,
  ): Promise<PublicationPaymentRow | null> {
    const rows = await tx.query<PublicationPaymentRow>(
      `UPDATE candidate_publication_payments
       SET status = 'paid', paid_at = now(), updated_at = now()
       WHERE id = $1 AND status = 'pending' RETURNING *`,
      [id],
    );
    return rows[0] ?? null;
  },

  async settleFailed(
    tx: TransactionClient,
    id: string,
  ): Promise<PublicationPaymentRow | null> {
    const rows = await tx.query<PublicationPaymentRow>(
      `UPDATE candidate_publication_payments
       SET status = 'failed', updated_at = now()
       WHERE id = $1 AND status = 'pending' RETURNING *`,
      [id],
    );
    return rows[0] ?? null;
  },

  async publishProfile(
    tx: TransactionClient,
    candidateProfileId: string,
    paymentId: string,
  ): Promise<void> {
    await tx.query(
      `UPDATE candidate_profiles
       SET profile_status = 'published',
           visibility = 'visible',
           publication_payment_id = $2,
           last_updated_at = now(),
           updated_at = now()
       WHERE id = $1`,
      [candidateProfileId, paymentId],
    );
  },
};