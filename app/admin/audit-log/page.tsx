import { auth } from "@clerk/nextjs/server";
import { AdminAccessGuard } from "@/components/admin/admin-access-guard";
import { AdminErrorState } from "@/components/admin/admin-error-state";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { AdminTable, type Column } from "@/components/admin/admin-table";
import { AdminFilters, type FilterField } from "@/components/admin/admin-filters";
import { Pagination } from "@/components/ui/pagination";
import { buildPaginationHrefs } from "@/lib/admin/pagination";
import { fetchAuditLog, AdminApiError } from "@/lib/admin/api";
import type { AuditLogEntry } from "@/lib/admin/types";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

type SearchParams = { action?: string; page?: string };

const actionOptions = [
  { value: "candidate.verify", label: "Verify Candidate" },
  { value: "candidate.suspend", label: "Suspend Candidate" },
  { value: "candidate.activate", label: "Activate Candidate" },
  { value: "candidate.delete", label: "Delete Candidate" },
  { value: "employer.suspend", label: "Suspend Employer" },
  { value: "employer.activate", label: "Activate Employer" },
  { value: "verification.approve", label: "Approve Verification" },
  { value: "verification.reject", label: "Reject Verification" },
  { value: "payment.refund", label: "Refund Payment" },
  { value: "package.create", label: "Create Package" },
  { value: "package.update", label: "Update Package" },
  { value: "package.delete", label: "Delete Package" },
  { value: "category.create", label: "Create Category" },
  { value: "category.update", label: "Update Category" },
  { value: "category.delete", label: "Delete Category" },
];

export default async function AdminAuditLogPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  return (
    <AdminAccessGuard>
      <AuditLogContent params={params} />
    </AdminAccessGuard>
  );
}

async function AuditLogContent({ params }: { params: SearchParams }) {
  const { getToken } = await auth();
  const token = await getToken();
  if (!token) return <AdminErrorState message="Authentication required." />;

  const page = parseInt(params.page ?? "1", 10);
  const pageSize = 20;

  let items: AuditLogEntry[] = [];
  let total = 0;
  let error: string | null = null;

  try {
    const result = await fetchAuditLog(token, {
      action: params.action,
      page,
      pageSize,
    });
    items = result.items;
    total = result.total;
  } catch (err) {
    error = err instanceof AdminApiError ? err.message : "Could not load audit log.";
  }

  if (error) return <AdminErrorState message={error} retryHref="/admin/audit-log" />;

  const filterFields: FilterField[] = [
    { name: "action", label: "Action", type: "select", options: actionOptions },
  ];

  const columns: Column<AuditLogEntry>[] = [
    { key: "timestamp", header: "Timestamp", render: (row) => new Date(row.createdAt).toLocaleString() },
    { key: "admin", header: "Admin", render: (row) => row.adminEmail },
    { key: "action", header: "Action", render: (row) => row.actionType },
    { key: "entityType", header: "Target type", render: (row) => row.entityType },
    { key: "entityId", header: "Target ID", render: (row) => row.entityId ?? "—" },
  ];

  const totalPages = Math.ceil(total / pageSize);

  return (
    <div className={styles.list}>
      <AdminPageHeader
        eyebrow="TALENT LINK / ADMIN"
        title="Audit Log"
        lead="Immutable record of all administrative actions."
      />
      <AdminFilters fields={filterFields} />
      <AdminTable
        columns={columns}
        rows={items}
        emptyTitle="No audit entries"
        emptyDescription="Administrative actions will be logged here."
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