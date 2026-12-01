import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { AdminAccessGuard } from "@/components/admin/admin-access-guard";
import { AdminErrorState } from "@/components/admin/admin-error-state";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { AdminTable, type Column } from "@/components/admin/admin-table";
import { AdminActionButton } from "@/components/admin/admin-action-button";
import { Pagination } from "@/components/ui/pagination";
import { fetchAdminCandidates, verifyCandidate, suspendCandidate, deleteCandidate, AdminApiError } from "@/lib/admin/api";
import type { AdminCandidateListItem } from "@/lib/admin/types";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

type SearchParams = { search?: string; verificationStatus?: string; accountStatus?: string; page?: string };

export default async function AdminCandidatesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  return (
    <AdminAccessGuard>
      <CandidatesContent params={params} />
    </AdminAccessGuard>
  );
}

async function CandidatesContent({ params }: { params: SearchParams }) {
  const { getToken } = await auth();
  const token = await getToken();
  if (!token) return <AdminErrorState message="Authentication required." />;

  const page = parseInt(params.page ?? "1", 10);
  const pageSize = 20;

  let items: AdminCandidateListItem[] = [];
  let total = 0;
  let error: string | null = null;

  try {
    const result = await fetchAdminCandidates(token, {
      search: params.search,
      verificationStatus: params.verificationStatus,
      accountStatus: params.accountStatus,
      page,
      pageSize,
    });
    items = result.items;
    total = result.total;
  } catch (err) {
    error = err instanceof AdminApiError ? err.message : "Could not load candidates.";
  }

  if (error) return <AdminErrorState message={error} retryHref="/admin/candidates" />;

  const columns: Column<AdminCandidateListItem>[] = [
    { key: "name", header: "Name", render: (row) => <Link href={`/admin/candidates/${row.id}`}>{row.fullName || "—"}</Link> },
    { key: "headline", header: "Headline", render: (row) => row.headline },
    { key: "verification", header: "Verification", render: (row) => row.verificationStatus },
    { key: "completion", header: "Profile %", render: (row) => `${row.profileCompletion}%` },
    { key: "status", header: "Account", render: (row) => row.accountStatus },
    { key: "created", header: "Joined", render: (row) => new Date(row.createdAt).toLocaleDateString() },
  ];

  const totalPages = Math.ceil(total / pageSize);

  return (
    <div className={styles.list}>
      <AdminPageHeader eyebrow="TALENT LINK / ADMIN" title="Candidates" lead="Search, verify, and manage candidate accounts." />
      <AdminTable
        columns={columns}
        rows={items}
        emptyTitle="No candidates found"
        emptyDescription="Try adjusting your filters."
        actions={(row) => (
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <AdminActionButton label="Verify" variant="soft" mutation={(t) => verifyCandidate(t, row.id)} />
            <AdminActionButton label="Suspend" variant="outline" confirmPrompt="Suspend this candidate?" mutation={(t) => suspendCandidate(t, row.id)} />
            <AdminActionButton label="Delete" variant="danger" confirmPrompt="Permanently delete this candidate?" mutation={(t) => deleteCandidate(t, row.id)} />
          </div>
        )}
      />
      <Pagination
        page={page}
        totalPages={totalPages}
        hasMore={page < totalPages}
        onPrev={() => window.history.back()}
        onNext={() => window.history.forward()}
      />
    </div>
  );
}