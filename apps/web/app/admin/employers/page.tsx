import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { AdminAccessGuard } from "@/components/admin/admin-access-guard";
import { AdminErrorState } from "@/components/admin/admin-error-state";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { AdminTable, type Column } from "@/components/admin/admin-table";
import { AdminActionButton } from "@/components/admin/admin-action-button";
import { Pagination } from "@/components/ui/pagination";
import { buildPaginationHrefs } from "@/lib/admin/pagination";
import { fetchAdminEmployers, AdminApiError } from "@/lib/admin/api";
import type { AdminEmployerListItem } from "@/lib/admin/types";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

type SearchParams = { search?: string; accountStatus?: string; page?: string };

export default async function AdminEmployersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  return (
    <AdminAccessGuard>
      <EmployersContent params={params} />
    </AdminAccessGuard>
  );
}

async function EmployersContent({ params }: { params: SearchParams }) {
  const { getToken } = await auth();
  const token = await getToken();
  if (!token) return <AdminErrorState message="Authentication required." />;

  const page = parseInt(params.page ?? "1", 10);
  const pageSize = 20;

  let items: AdminEmployerListItem[] = [];
  let total = 0;
  let error: string | null = null;

  try {
    const result = await fetchAdminEmployers(token, {
      search: params.search,
      accountStatus: params.accountStatus,
      page,
      pageSize,
    });
    items = result.items;
    total = result.total;
  } catch (err) {
    error = err instanceof AdminApiError ? err.message : "Could not load employers.";
  }

  if (error) return <AdminErrorState message={error} retryHref="/admin/employers" />;

  const columns: Column<AdminEmployerListItem>[] = [
    { key: "organization", header: "Organization", render: (row) => <Link href={`/admin/employers/${row.id}`}>{row.organization || "—"}</Link> },
    { key: "contact", header: "Contact", render: (row) => row.contactName },
    { key: "status", header: "Account", render: (row) => row.accountStatus },
    { key: "created", header: "Joined", render: (row) => new Date(row.createdAt).toLocaleDateString() },
  ];

  const totalPages = Math.ceil(total / pageSize);

  return (
    <div className={styles.list}>
      <AdminPageHeader eyebrow="TALENT LINK / ADMIN" title="Employers" lead="Manage employer accounts and payment history." />
      <AdminTable
        columns={columns}
        rows={items}
        emptyTitle="No employers found"
        emptyDescription="Try adjusting your filters."
        actions={(row) => (
          <div style={{ display: "flex", gap: "0.5rem" }}>
            {row.accountStatus === "active" ? (
              <AdminActionButton label="Suspend" variant="outline" confirmPrompt="Suspend this employer?" action={{ type: "employer.suspend", id: row.id }} />
            ) : (
              <AdminActionButton label="Activate" variant="soft" action={{ type: "employer.activate", id: row.id }} />
            )}
            <AdminActionButton label="Delete" variant="danger" confirmPrompt="Delete this employer? This cannot be undone." action={{ type: "employer.delete", id: row.id }} />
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