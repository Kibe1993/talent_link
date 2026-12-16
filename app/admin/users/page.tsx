import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { AdminAccessGuard } from "@/components/admin/admin-access-guard";
import { AdminErrorState } from "@/components/admin/admin-error-state";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { AdminTable, type Column } from "@/components/admin/admin-table";
import { AdminActionButton } from "@/components/admin/admin-action-button";
import { AdminModalTrigger } from "@/components/admin/admin-modal-trigger";
import { AdminCountBadge } from "@/components/admin/admin-count-badge";
import { Pagination } from "@/components/ui/pagination";
import { buildPaginationHrefs } from "@/lib/admin/pagination";
import { fetchAdminUsers, AdminApiError } from "@/lib/admin/api";
import { requireAdmin } from "@/lib/server/auth/require-admin";
import type { AdminUserListItem } from "@/lib/admin/types";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

type SearchParams = { search?: string; role?: string; status?: string; page?: string };

export default async function AdminUsersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  return (
    <AdminAccessGuard>
      <UsersContent params={params} />
    </AdminAccessGuard>
  );
}

async function UsersContent({ params }: { params: SearchParams }) {
  const { getToken } = await auth();
  const token = await getToken();
  if (!token) return <AdminErrorState message="Authentication required." />;

  let principalUserId: string | null = null;
  try {
    const principal = await requireAdmin();
    principalUserId = principal.userId;
  } catch {
    /* AdminAccessGuard already handles auth */
  }

  const page = parseInt(params.page ?? "1", 10);
  const pageSize = 20;

  let items: AdminUserListItem[] = [];
  let total = 0;
  let adminCount = 0;
  let error: string | null = null;

  try {
    const result = await fetchAdminUsers(token, {
      search: params.search,
      role: params.role,
      status: params.status,
      page,
      pageSize,
    });
    items = result.items;
    total = result.total;
    adminCount = result.adminCount;
  } catch (err) {
    error = err instanceof AdminApiError ? err.message : "Could not load users.";
  }

  if (error) return <AdminErrorState message={error} retryHref="/admin/users" />;

  const columns: Column<AdminUserListItem>[] = [
    { key: "email", header: "Email", render: (row) => row.email ?? "—" },
    { key: "clerkId", header: "Clerk User ID", render: (row) => <Link href={`/admin/users/${row.id}`}>{row.clerkUserId}</Link> },
    { key: "roles", header: "Roles", render: (row) => row.roles.join(", ") || "—" },
    { key: "status", header: "Status", render: (row) => row.status },
    { key: "created", header: "Joined", render: (row) => new Date(row.createdAt).toLocaleDateString() },
  ];

  const totalPages = Math.ceil(total / pageSize);
  const roleOptions = [
    { value: "", label: "All roles" },
    { value: "candidate", label: "Candidate" },
    { value: "employer", label: "Employer" },
    { value: "staff", label: "Staff" },
    { value: "admin", label: "Admin" },
  ];
  const statusOptions = [
    { value: "", label: "All statuses" },
    { value: "active", label: "Active" },
    { value: "suspended", label: "Suspended" },
    { value: "deleted", label: "Deleted" },
  ];

  return (
    <div className={styles.list}>
      <AdminPageHeader eyebrow="TALENT LINK / ADMIN" title="Users" lead="Manage user accounts and admin roles." />
      <div className={styles.toolbar}>
        <AdminCountBadge count={adminCount} />
        <AdminModalTrigger
          triggerLabel="Provision New Admin"
          triggerVariant="primary"
          title="Provision New Admin"
          action={{ type: "user.provision_admin" }}
          fields={[
            { name: "clerkUserId", label: "Clerk User ID", type: "text", required: true },
            { name: "email", label: "Email (optional)", type: "text" },
          ]}
          submitLabel="Provision"
        />
      </div>
      <form className={styles.filters} method="GET">
        <input className={styles.searchInput} type="text" name="search" defaultValue={params.search ?? ""} placeholder="Search by email or Clerk ID..." />
        <select className={styles.select} name="role" defaultValue={params.role ?? ""}>
          {roleOptions.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
        </select>
        <select className={styles.select} name="status" defaultValue={params.status ?? ""}>
          {statusOptions.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
        </select>
        <button className={styles.filterBtn} type="submit">Filter</button>
      </form>
      <AdminTable
        columns={columns}
        rows={items}
        emptyTitle="No users found"
        emptyDescription="Try adjusting your filters."
        actions={(row) => (
          <div className={styles.actions}>
            {!row.roles.includes("admin") && row.status !== "deleted" && (
              <AdminActionButton label="Grant Admin" variant="soft" action={{ type: "user.grant_admin", id: row.id }} />
            )}
            {row.roles.includes("admin") && (
              <AdminActionButton
                label="Revoke Admin"
                variant="outline"
                confirmPrompt="Revoke admin from this user?"
                action={{ type: "user.revoke_admin", id: row.id }}
                disabled={row.id === principalUserId}
              />
            )}
            {row.status === "active" && (
              <AdminActionButton
                label="Suspend"
                variant="outline"
                confirmPrompt="Suspend this user?"
                action={{ type: "user.suspend", id: row.id }}
                disabled={row.id === principalUserId}
              />
            )}
            {row.status === "suspended" && (
              <AdminActionButton label="Activate" variant="soft" action={{ type: "user.activate", id: row.id }} />
            )}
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