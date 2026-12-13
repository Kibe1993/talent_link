import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { AdminAccessGuard } from "@/components/admin/admin-access-guard";
import { AdminErrorState } from "@/components/admin/admin-error-state";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { AdminActionButton } from "@/components/admin/admin-action-button";
import { fetchAdminEmployerDetail, AdminApiError } from "@/lib/admin/api";
import styles from "../page.module.css";

export const dynamic = "force-dynamic";

export default async function AdminEmployerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <AdminAccessGuard>
      <EmployerDetailContent id={id} />
    </AdminAccessGuard>
  );
}

async function EmployerDetailContent({ id }: { id: string }) {
  const { getToken } = await auth();
  const token = await getToken();
  if (!token) return <AdminErrorState message="Authentication required." />;

  let detail: Record<string, unknown> | null = null;
  let error: string | null = null;

  try {
    detail = await fetchAdminEmployerDetail(token, id) as unknown as Record<string, unknown>;
  } catch (err) {
    error = err instanceof AdminApiError ? err.message : "Could not load employer details.";
  }

  if (error) return <AdminErrorState message={error} retryHref={`/admin/employers/${id}`} />;
  if (!detail) return <AdminErrorState message="Employer not found." />;

  const fields: { label: string; value: unknown }[] = [
    { label: "Organization", value: detail.organization },
    { label: "Contact name", value: detail.contactName },
    { label: "Email", value: detail.email },
    { label: "About", value: detail.about },
    { label: "Account status", value: detail.status },
    { label: "County", value: detail.countyId },
    { label: "Clerk user ID", value: detail.clerkUserId },
    { label: "Profile ID", value: detail.profileId },
    { label: "Created at", value: detail.createdAt ? new Date(detail.createdAt as string).toLocaleString() : null },
  ];

  return (
    <div className={styles.detail}>
      <Link href="/admin/employers" style={{ display: "inline-flex", gap: "0.5rem", alignItems: "center", color: "var(--color-primary)" }}>
        <ArrowLeft size={16} aria-hidden="true" /> Back to employers
      </Link>
      <AdminPageHeader eyebrow="TALENT LINK / ADMIN" title={String(detail.organization ?? "Employer")} lead="Full employer profile — all fields visible to administrators." />
      <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
        <AdminActionButton label="Suspend" variant="outline" confirmPrompt="Suspend this employer?" action={{ type: "employer.suspend", id }} />
        <AdminActionButton label="Activate" variant="soft" action={{ type: "employer.activate", id }} />
        <AdminActionButton label="Delete" variant="danger" confirmPrompt="Delete this employer? This cannot be undone." action={{ type: "employer.delete", id }} />
      </div>
      <dl style={{ display: "grid", gridTemplateColumns: "max-content 1fr", gap: "0.75rem 1.5rem" }}>
        {fields.map((f) => (
          <div key={f.label} style={{ display: "contents" }}>
            <dt style={{ fontWeight: 600, color: "var(--color-text-secondary)" }}>{f.label}</dt>
            <dd>{f.value != null && f.value !== "" ? String(f.value) : "—"}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}