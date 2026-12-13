import { withTransaction, type TransactionClient } from "../db";
import type { Principal } from "../auth/principal";
import { paymentsRepository, type PaymentRow, type AdminPaymentRow, type RevenueSummaryRow } from "../repositories/payments.repository";
import { packagesRepository } from "../repositories/packages.repository";
import { employerProfilesRepository } from "../repositories/employer-profiles.repository";
import { auditLogRepository } from "../repositories/audit-log.repository";
import { ErrNotFound, ErrInvalidPaymentState } from "../errors";

export function translatePaymentStatus(dbStatus: string): string {
  return dbStatus === "paid" ? "completed" : dbStatus;
}

export interface RecordPaymentInput {
  employerId: string;
  packageId: string;
  provider: string;
  providerRef: string;
  amountCents: number;
  currency: string;
  phone: string | null;
}

export interface AdminPaymentsResult {
  payments: AdminPaymentRow[];
  total: number;
  revenue: RevenueSummaryRow;
}

export const paymentsService = {
  async record(input: RecordPaymentInput): Promise<PaymentRow> {
    const pkg = await packagesRepository.findById(input.packageId);
    if (!pkg) {
      throw ErrNotFound;
    }

    return withTransaction(async (tx) => {
      return paymentsRepository.insert(tx, {
        employerId: input.employerId,
        packageId: input.packageId,
        provider: input.provider,
        providerRef: input.providerRef,
        status: "pending",
        amountCents: input.amountCents,
        currency: input.currency,
        phone: input.phone,
      });
    });
  },

  async settle(tx: TransactionClient, paymentId: string, status: string, paidAt: Date): Promise<PaymentRow | null> {
    return paymentsRepository.settle(tx, paymentId, status, paidAt);
  },

  async listForEmployer(userId: string) {
    const employerProfile = await employerProfilesRepository.findByUserId(userId);
    if (!employerProfile) {
      throw ErrNotFound;
    }
    const payments = await paymentsRepository.findByEmployer(employerProfile.id);
    return payments.map((p) => ({ ...p, status: translatePaymentStatus(p.status) }));
  },

  async listForAdmin(status: string, limit: number, offset: number): Promise<AdminPaymentsResult> {
    const [payments, total, revenue] = await Promise.all([
      paymentsRepository.listForAdmin(status, limit, offset),
      paymentsRepository.countForAdmin(status),
      paymentsRepository.getRevenueSummary(),
    ]);

    return {
      payments: payments.map((p) => ({ ...p, status: translatePaymentStatus(p.status) })),
      total,
      revenue,
    };
  },

  async refund(principal: Principal, paymentId: string, reason?: string): Promise<PaymentRow> {
    return withTransaction(async (tx) => {
      const payment = await paymentsRepository.refund(tx, paymentId);
      if (!payment) {
        throw ErrInvalidPaymentState;
      }
      await auditLogRepository.insertWithinTx(tx, principal.userId, "payment.refund", "payment", paymentId, {
        reason: reason ?? "",
        amountCents: payment.amount_cents,
      });
      return payment;
    });
  },
};