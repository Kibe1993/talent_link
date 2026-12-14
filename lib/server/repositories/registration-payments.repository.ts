import { getPool, type TransactionClient, type QueryResult } from "../db";

export type RegistrationPaymentStatus = "pending" | "paid" | "failed";
export type RegistrationPaymentProvider = "mpesa" | "paypal";

export interface RegistrationPaymentRow {
  id: string;
  candidate_profile_id: string;
  provider: RegistrationPaymentProvider;
  provider_ref: string;
  status: RegistrationPaymentStatus;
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

export const registrationPaymentsRepository = {
  async create(input: {
    candidateProfileId: string;
    provider: RegistrationPaymentProvider;
    providerRef: string;
    amountCents: number;
    currency: string;
    phone: string | null;
    checkoutUrl: string | null;
  }): Promise<RegistrationPaymentRow> {
    const rows = await query<RegistrationPaymentRow>(
      null,
      `INSERT INTO candidate_registration_payments (
         candidate_profile_id, provider, provider_ref, status,
         amount_cents, currency, phone, checkout_url
       ) VALUES ($1, $2, $3, 'pending', $4, $5, $6, $7) RETURNING *`,
      [
        input.candidateProfileId,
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

  async findById(id: string): Promise<RegistrationPaymentRow | null> {
    const rows = await query<RegistrationPaymentRow>(
      null,
      `SELECT * FROM candidate_registration_payments WHERE id = $1`,
      [id],
    );
    return rows[0] ?? null;
  },

  async findByProviderRef(providerRef: string): Promise<RegistrationPaymentRow | null> {
    const rows = await query<RegistrationPaymentRow>(
      null,
      `SELECT * FROM candidate_registration_payments WHERE provider_ref = $1`,
      [providerRef],
    );
    return rows[0] ?? null;
  },

  async findActiveByProfile(candidateProfileId: string): Promise<RegistrationPaymentRow | null> {
    const rows = await query<RegistrationPaymentRow>(
      null,
      `SELECT * FROM candidate_registration_payments
       WHERE candidate_profile_id = $1 AND status != 'failed'
       ORDER BY created_at DESC LIMIT 1`,
      [candidateProfileId],
    );
    return rows[0] ?? null;
  },

  async findPaidByProfile(candidateProfileId: string): Promise<RegistrationPaymentRow | null> {
    const rows = await query<RegistrationPaymentRow>(
      null,
      `SELECT * FROM candidate_registration_payments
       WHERE candidate_profile_id = $1 AND status = 'paid' LIMIT 1`,
      [candidateProfileId],
    );
    return rows[0] ?? null;
  },

  async lockByProviderRef(
    tx: TransactionClient,
    providerRef: string,
  ): Promise<RegistrationPaymentRow | null> {
    const rows = await tx.query<RegistrationPaymentRow>(
      `SELECT * FROM candidate_registration_payments
       WHERE provider_ref = $1 AND status = 'pending' FOR UPDATE`,
      [providerRef],
    );
    return rows[0] ?? null;
  },

  async settlePaid(
    tx: TransactionClient,
    id: string,
  ): Promise<RegistrationPaymentRow | null> {
    const rows = await tx.query<RegistrationPaymentRow>(
      `UPDATE candidate_registration_payments
       SET status = 'paid', paid_at = now(), updated_at = now()
       WHERE id = $1 AND status = 'pending' RETURNING *`,
      [id],
    );
    return rows[0] ?? null;
  },

  async settleFailed(
    tx: TransactionClient,
    id: string,
  ): Promise<RegistrationPaymentRow | null> {
    const rows = await tx.query<RegistrationPaymentRow>(
      `UPDATE candidate_registration_payments
       SET status = 'failed', updated_at = now()
       WHERE id = $1 AND status = 'pending' RETURNING *`,
      [id],
    );
    return rows[0] ?? null;
  },
};