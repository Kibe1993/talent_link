import { getPool, type TransactionClient, type QueryResult } from "../db";

export interface PaymentRow {
  id: string;
  employer_id: string;
  package_id: string;
  provider: string;
  provider_ref: string;
  status: string;
  amount_cents: number;
  currency: string;
  phone: string | null;
  paid_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface EmployerPaymentRow extends PaymentRow {
  package_name: string;
}

export interface AdminPaymentRow extends PaymentRow {
  organization: string;
  package_name: string;
}

export interface RevenueSummaryRow {
  total_revenue_cents: bigint;
  transaction_count: bigint;
  refund_total_cents: bigint;
}

export interface ScreeningPaymentRow {
  id: string;
  candidate_id: string;
  package_id: string;
  provider: string;
  provider_ref: string;
  status: string;
  amount_cents: number;
  currency: string;
  phone: string | null;
  paid_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

async function query<T>(tx: TransactionClient | null, text: string, params: unknown[]): Promise<QueryResult<T>> {
  if (tx) return tx.query<T>(text, params);
  return (await getPool()).query<T>(text, params);
}

export const paymentsRepository = {
  async insert(tx: TransactionClient, payment: {
    employerId: string; packageId: string; provider: string; providerRef: string;
    status: string; amountCents: number; currency: string; phone: string | null;
  }): Promise<PaymentRow> {
    const rows = await tx.query<PaymentRow>(
      `INSERT INTO payments (employer_id, package_id, provider, provider_ref, status, amount_cents, currency, phone)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [payment.employerId, payment.packageId, payment.provider, payment.providerRef, payment.status, payment.amountCents, payment.currency, payment.phone],
    );
    return rows[0];
  },

  async findById(id: string): Promise<PaymentRow | null> {
    const rows = await (await getPool()).query<PaymentRow>(`SELECT * FROM payments WHERE id = $1`, [id]);
    return rows[0] ?? null;
  },

  async findByProviderRef(providerRef: string): Promise<PaymentRow | null> {
    const rows = await (await getPool()).query<PaymentRow>(`SELECT * FROM payments WHERE provider_ref = $1`, [providerRef]);
    return rows[0] ?? null;
  },

  async settle(tx: TransactionClient, id: string, status: string, paidAt: Date): Promise<PaymentRow | null> {
    const rows = await tx.query<PaymentRow>(
      `UPDATE payments SET status = $2, paid_at = $3, updated_at = now() WHERE id = $1 AND status = 'pending' RETURNING *`,
      [id, status, paidAt],
    );
    return rows[0] ?? null;
  },

  async findByEmployer(employerId: string, limit = 50, offset = 0): Promise<EmployerPaymentRow[]> {
    return (await getPool()).query<EmployerPaymentRow>(
      `SELECT p.*, pkg.name AS package_name
       FROM payments p JOIN packages pkg ON p.package_id = pkg.id
       WHERE p.employer_id = $1 ORDER BY p.created_at DESC LIMIT $2 OFFSET $3`,
      [employerId, limit, offset],
    );
  },

  async listForAdmin(status: string, limit: number, offset: number): Promise<AdminPaymentRow[]> {
    return (await getPool()).query<AdminPaymentRow>(
      `SELECT p.id, p.employer_id, p.package_id, p.provider, p.provider_ref, p.status,
              p.amount_cents, p.currency, p.paid_at, p.created_at, p.updated_at,
              ep.organization, pkg.name AS package_name
       FROM payments p
       JOIN employer_profiles ep ON p.employer_id = ep.id
       JOIN packages pkg ON p.package_id = pkg.id
       WHERE ($1::text = '' OR p.status = $1)
       ORDER BY p.created_at DESC LIMIT $2 OFFSET $3`,
      [status, limit, offset],
    );
  },

  async countForAdmin(status: string): Promise<number> {
    const rows = await (await getPool()).query<{ count: bigint }>(
      `SELECT count(*)::bigint FROM payments WHERE ($1::text = '' OR status = $1)`,
      [status],
    );
    return Number(rows[0].count);
  },

  async refund(tx: TransactionClient, id: string): Promise<PaymentRow | null> {
    const rows = await tx.query<PaymentRow>(
      `UPDATE payments SET status = 'refunded', updated_at = now() WHERE id = $1 AND status = 'paid' RETURNING *`,
      [id],
    );
    return rows[0] ?? null;
  },

  async getRevenueSummary(): Promise<RevenueSummaryRow> {
    const rows = await (await getPool()).query<RevenueSummaryRow>(
      `SELECT
         COALESCE(sum(CASE WHEN status = 'paid' THEN amount_cents ELSE 0 END), 0)::bigint AS total_revenue_cents,
         count(*)::bigint AS transaction_count,
         COALESCE(sum(CASE WHEN status = 'refunded' THEN amount_cents ELSE 0 END), 0)::bigint AS refund_total_cents
       FROM payments`,
    );
    return rows[0];
  },

  async createScreeningPayment(tx: TransactionClient, payment: {
    candidateId: string; packageId: string; provider: string; providerRef: string;
    status: string; amountCents: number; currency: string; phone: string | null;
  }): Promise<ScreeningPaymentRow> {
    const rows = await tx.query<ScreeningPaymentRow>(
      `INSERT INTO screening_payments (candidate_id, package_id, provider, provider_ref, status, amount_cents, currency, phone)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [payment.candidateId, payment.packageId, payment.provider, payment.providerRef, payment.status, payment.amountCents, payment.currency, payment.phone],
    );
    return rows[0];
  },

  async getScreeningPaymentByProviderRef(providerRef: string): Promise<ScreeningPaymentRow | null> {
    const rows = await (await getPool()).query<ScreeningPaymentRow>(
      `SELECT * FROM screening_payments WHERE provider_ref = $1`,
      [providerRef],
    );
    return rows[0] ?? null;
  },

  async settleScreeningPayment(tx: TransactionClient, id: string, status: string, paidAt: Date): Promise<ScreeningPaymentRow | null> {
    const rows = await tx.query<ScreeningPaymentRow>(
      `UPDATE screening_payments SET status = $2, paid_at = $3, updated_at = now() WHERE id = $1 AND status = 'pending' RETURNING *`,
      [id, status, paidAt],
    );
    return rows[0] ?? null;
  },

  async findPaidScreeningForCandidate(candidateProfileId: string): Promise<ScreeningPaymentRow | null> {
    const rows = await (await getPool()).query<ScreeningPaymentRow>(
      `SELECT * FROM screening_payments WHERE candidate_id = $1 AND status = 'paid' ORDER BY paid_at DESC LIMIT 1`,
      [candidateProfileId],
    );
    return rows[0] ?? null;
  },
};