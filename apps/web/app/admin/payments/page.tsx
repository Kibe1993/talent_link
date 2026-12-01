import { auth } from "@clerk/nextjs/server";
import { AdminAccessGuard } from "@/components/admin/admin-access-guard";
import { AdminErrorState } from "@/components/admin/admin-error-state";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { AdminTable, type Column } from "@/components/admin/admin-table";
import { AdminActionButton } from "@/components/admin/admin-action-button";
import { AdminFilters, type FilterField } from "@/components/admin/admin-filters";
import { Pagination } from "@/components/ui/pagination";
import { buildPaginationHrefs } from "@/lib/admin/pagination";
import { StatTile } from "@/components/ui/stat-tile";
import { fetchAdminPayments, AdminApiError } from "@/lib/admin/api";
import type { AdminPaymentTransaction, AdminPaymentsResponse } from "@/lib/admin/types";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

type SearchParams = { status?: string; page?: string };

const statusOptions = [
  { value: "completed", label: "Completed" },
  { value: "pending", label: "Pending" },
  { value: "failed", label: "Failed" },
  { value: "refunded", label: "Refunded" },
];

function formatCurrency(cents: number, currency: string): string {
  return `${(cents / 100).toFixed(2)} ${currency}`;
}

export default async function AdminPaymentsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  return (
    <AdminAccessGuard>
      <PaymentsContent params={params} />
    </AdminAccessGuard>
  );
}

async function PaymentsContent({ params }: { params: SearchParams }) {
  const { getToken } = await auth();
  const token = await getToken();
  if (!token) return <AdminErrorState message="Authentication required." />;

  const page = parseInt(params.page ?? "1", 10);
  const pageSize = 20;

  let response: AdminPaymentsResponse | null = null;
  let error: string | null = null;

  try {
    response = await fetchAdminPayments(token, {
      status: params.status,
      page,
      pageSize,
    });
  } catch (err) {
    error = err instanceof AdminApiError ? err.message : "Could not load payments.";
  }

  if (error || !response) return <AdminErrorState message={error ?? "Could not load payments."} retryHref="/admin/payments" />;

  const filterFields: FilterField[] = [
    { name: "status", label: "Status", type: "select", options: statusOptions },
  ];

  const columns: Column<AdminPaymentTransaction>[] = [
    { key: "employer", header: "Employer", render: (row) => row.organization },
    { key: "amount", header: "Amount", render: (row) => formatCurrency(row.amountCents, row.currency) },
    { key: "status", header: "Status", render: (row) => row.status },
    { key: "package", header: "Package", render: (row) => row.packageName },
    { key: "date", header: "Date", render: (row) => new Date(row.createdAt).toLocaleDateString() },
  ];

  const totalPages = Math.ceil(response.total / pageSize);
  const canRefund = (status: string) => status === "completed" || status === "paid";

  return (
    <div className={styles.list}>
      <AdminPageHeader
        eyebrow="TALENT LINK / ADMIN"
        title="Payments"
        lead="All platform payments, revenue summary, and refunds."
      />
      <div className={styles.summary}>
        <StatTile label="Total Revenue" value={formatCurrency(response.revenueSummary.totalRevenueCents, "KES")} />
        <StatTile label="Transactions" value={response.revenueSummary.transactionCount} />
        <StatTile label="Refunds" value={formatCurrency(response.revenueSummary.refundTotalCents, "KES")} />
      </div>
      <AdminFilters fields={filterFields} />
      <AdminTable
        columns={columns}
        rows={response.items}
        emptyTitle="No payments recorded"
        emptyDescription="Transactions will appear here once payments are processed."
        actions={(row) =>
          canRefund(row.status) ? (
            <AdminActionButton
              label="Refund"
              variant="danger"
              requiresReason
              reasonLabel="Refund reason"
              action={{ type: "payment.refund", id: row.id }}
            />
          ) : null
        }
      />
      <Pagination
        page={page}
        totalPages={totalPages}
        hasMore={page < totalPages}
        {...buildPaginationHrefs(params, page, page < totalPages)}
      />
    </div>
  );
}