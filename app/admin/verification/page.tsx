import { auth } from "@clerk/nextjs/server";
import { AdminAccessGuard } from "@/components/admin/admin-access-guard";
import { AdminErrorState } from "@/components/admin/admin-error-state";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { AdminTable, type Column } from "@/components/admin/admin-table";
import { AdminActionButton } from "@/components/admin/admin-action-button";
import { fetchVerificationQueue, AdminApiError } from "@/lib/admin/api";
import type { VerificationQueueEntry } from "@/lib/admin/types";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

type SearchParams = { candidatePage?: string; employerPage?: string };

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

  const candidatePage = parseInt(params.candidatePage ?? "1", 10);
  const employerPage = parseInt(params.employerPage ?? "1", 10);
  const pageSize = 20;

  let candidateItems: VerificationQueueEntry[] = [];
  let candidateTotal = 0;
  let employerItems: VerificationQueueEntry[] = [];
  let employerTotal = 0;
  let error: string | null = null;

  try {
    const [candidateResult, employerResult] = await Promise.all([
      fetchVerificationQueue(token, { page: candidatePage, pageSize, subjectType: "candidate" }),
      fetchVerificationQueue(token, { page: employerPage, pageSize, subjectType: "employer" }),
    ]);
    candidateItems = candidateResult.items;
    candidateTotal = candidateResult.total;
    employerItems = employerResult.items;
    employerTotal = employerResult.total;
  } catch (err) {
    error = err instanceof AdminApiError ? err.message : "Could not load verification queue.";
  }

  if (error) return <AdminErrorState message={error} retryHref="/admin/verification" />;

  const candidateColumns: Column<VerificationQueueEntry>[] = [
    { key: "name", header: "Candidate", render: (row) => row.candidateName ?? "—" },
    { key: "document", header: "Document", render: (row) => row.documentType ?? "—" },
    { key: "submitted", header: "Submitted", render: (row) => new Date(row.createdAt).toLocaleDateString() },
    { key: "status", header: "Status", render: (row) => row.status },
  ];

  const employerColumns: Column<VerificationQueueEntry>[] = [
    { key: "organization", header: "Organization", render: (row) => row.organization ?? "—" },
    { key: "submitted", header: "Submitted", render: (row) => new Date(row.createdAt).toLocaleDateString() },
    { key: "status", header: "Status", render: (row) => row.status },
  ];

  const renderActions = (row: VerificationQueueEntry) => (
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
  );

  return (
    <div className={styles.queue}>
      <AdminPageHeader
        eyebrow="TALENT LINK / ADMIN"
        title="Verification Queue"
        lead="Review and decide on candidate and employer verification submissions."
      />
      <div className={styles.section}>
        <h2 className={styles.sectionHeading}>Candidate Verification ({candidateTotal})</h2>
        <AdminTable
          columns={candidateColumns}
          rows={candidateItems}
          emptyTitle="No pending candidate verifications"
          emptyDescription="All candidate submissions have been reviewed."
          actions={renderActions}
        />
      </div>
      <div className={styles.section}>
        <h2 className={styles.sectionHeading}>Employer Verification ({employerTotal})</h2>
        <AdminTable
          columns={employerColumns}
          rows={employerItems}
          emptyTitle="No pending employer verifications"
          emptyDescription="All employer submissions have been reviewed."
          actions={renderActions}
        />
      </div>
    </div>
  );
}