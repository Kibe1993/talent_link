import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { AdminAccessGuard } from "@/components/admin/admin-access-guard";
import { AdminErrorState } from "@/components/admin/admin-error-state";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { AdminActionButton } from "@/components/admin/admin-action-button";
import { fetchAdminUserDetail, AdminApiError } from "@/lib/admin/api";
import { requireAdmin } from "@/lib/server/auth/require-admin";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

export default async function AdminUserDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <AdminAccessGuard>
      <UserDetailContent id={id} />
    </AdminAccessGuard>
  );
}

async function UserDetailContent({ id }: { id: string }) {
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

  let user: { id: string; clerkUserId: string; email: string | null; status: string; createdAt: string; updatedAt: string } | null = null;
  let roles: string[] = [];
  let auditLog: { id: string; actionType: string; adminEmail: string | null; createdAt: string; details: Record<string, unknown> }[] = [];
  let error: string | null = null;
  let notFound = false;

  try {
    const result = await fetchAdminUserDetail(token, id);
    user = result.user;
    roles = result.roles;
    auditLog = result.auditLog;
  } catch (err) {
    if (err instanceof AdminApiError && err.status === 404) {
      notFound = true;
    } else {
      error = err instanceof AdminApiError ? err.message : "Could not load user detail.";
    }
  }

  if (notFound) return <AdminErrorState message="User not found." retryHref="/admin/users" />;
  if (error || !user) return <AdminErrorState message={error ?? "Could not load user detail."} retryHref="/admin/users" />;

  const isSelf = user.id === principalUserId;

  return (
    <div className={styles.detail}>
      <Link className={styles.backLink} href="/admin/users">&larr; Back to users</Link>
      <AdminPageHeader eyebrow="TALENT LINK / ADMIN" title={user.email ?? user.clerkUserId} lead="User account details and role management." />
      <div className={styles.actions}>
        {!roles.includes("admin") && user.status !== "deleted" && (
          <AdminActionButton label="Grant Admin" variant="soft" action={{ type: "user.grant_admin", id: user.id }} />
        )}
        {roles.includes("admin") && (
          <AdminActionButton
            label="Revoke Admin"
            variant="outline"
            confirmPrompt="Revoke admin from this user?"
            action={{ type: "user.revoke_admin", id: user.id }}
            disabled={isSelf}
          />
        )}
        {user.status === "active" && (
          <AdminActionButton
            label="Suspend"
            variant="outline"
            confirmPrompt="Suspend this user?"
            action={{ type: "user.suspend", id: user.id }}
            disabled={isSelf}
          />
        )}
        {user.status === "suspended" && (
          <AdminActionButton label="Activate" variant="soft" action={{ type: "user.activate", id: user.id }} />
        )}
      </div>
      <dl className={styles.fields}>
        <dt>Internal ID</dt><dd>{user.id}</dd>
        <dt>Email</dt><dd>{user.email ?? "—"}</dd>
        <dt>Clerk User ID</dt><dd>{user.clerkUserId}</dd>
        <dt>Account Status</dt><dd>{user.status}</dd>
        <dt>Roles</dt><dd>{roles.join(", ") || "—"}</dd>
        <dt>Created</dt><dd>{new Date(user.createdAt).toLocaleString()}</dd>
        <dt>Updated</dt><dd>{new Date(user.updatedAt).toLocaleString()}</dd>
      </dl>
      <section className={styles.auditSection}>
        <h2 className={styles.heading}>Recent audit log</h2>
        {auditLog.length === 0 ? (
          <p className={styles.empty}>No audit entries for this user.</p>
        ) : (
          <table className={styles.auditTable}>
            <thead>
              <tr>
                <th>Action</th>
                <th>Admin</th>
                <th>Time</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {auditLog.map((entry) => (
                <tr key={entry.id}>
                  <td>{entry.actionType}</td>
                  <td>{entry.adminEmail ?? "—"}</td>
                  <td>{new Date(entry.createdAt).toLocaleString()}</td>
                  <td>{Object.keys(entry.details).length > 0 ? JSON.stringify(entry.details) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}