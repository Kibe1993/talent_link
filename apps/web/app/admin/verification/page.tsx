import { auth } from "@clerk/nextjs/server";
import { AdminAccessGuard } from "@/components/admin/admin-access-guard";
import { AdminErrorState } from "@/components/admin/admin-error-state";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { AdminTable, type Column } from "@/components/admin/admin-table";
import { AdminActionButton } from "@/components/admin/admin-action-button";
import { Pagination } from "@/components/ui/pagination";
import { buildPaginationHrefs } from "@/lib/admin/pagination";
import { fetchVerificationQueue, AdminApiError } from "@/lib/admin/api";
import type { VerificationQueueEntry } from "@/lib/admin/types";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

type SearchParams = { page?: string };

export default async function AdminVerificationPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  return (
    <AdminAccessGuard>
      <VerificationContent params={params} />
    </AdminAccessGuard>
  );
}

async function VerificationContent({ params }: { params: SearchParams }) {
  const { getToken } = await auth();
  const token = await getToken();
  if (!token) return <AdminErrorState message="Authentication required." />;

  const page = parseInt(params.page ?? "1", 10);
  const pageSize = 20;

  let items: VerificationQueueEntry[] = [];
  let total = 0;
  let error: string | null = null;

  try {
    const result = await fetchVerificationQueue(token, { page, pageSize });
    items = result.items;
    total = result.total;
  } catch (err) {
    error = err instanceof AdminApiError ? err.message : "Could not load verification queue.";
  }

  if (error) return <AdminErrorState message={error} retryHref="/admin/verification" />;

  const columns: Column<VerificationQueueEntry>[] = [
    { key: "subject", header: "Subject", render: (row) => (row.subjectType === "employer" ? "Employer" : "Candidate") },
    { key: "name", header: "Name", render: (row) => (row.subjectType === "employer" ? (row.organization ?? "—") : (row.candidateName ?? "—")) },
    { key: "document", header: "Document", render: (row) => row.documentType ?? "—" },
    { key: "submitted", header: "Submitted", render: (row) => new Date(row.createdAt).toLocaleDateString() },
    { key: "status", header: "Status", render: (row) => row.status },
  ];

  const totalPages = Math.ceil(total / pageSize);

  return (
    <div className={styles.queue}>
      <AdminPageHeader
        eyebrow="TALENT LINK / ADMIN"
        title="Verification Queue"
        lead="Review and decide on candidate and employer verification submissions."
      />
      <AdminTable
        columns={columns}
        rows={items}
        emptyTitle="No pending verifications"
        emptyDescription="All submissions have been reviewed."
        actions={(row) => (
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <AdminActionButton
              label="Approve"
              variant="soft"
              action={{ type: "verification.decide", id: row.id, decision: "approved" }}
            />
            <AdminActionButton
              label="Reject"
              variant="danger"
              requiresReason
              reasonLabel="Rejection reason"
              action={{ type: "verification.decide", id: row.id, decision: "rejected" }}
            />
          </div>
        )}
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