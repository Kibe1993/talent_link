import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { AdminAccessGuard } from "@/components/admin/admin-access-guard";
import { AdminErrorState } from "@/components/admin/admin-error-state";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { AdminActionButton } from "@/components/admin/admin-action-button";
import { fetchAdminCandidateDetail, AdminApiError } from "@/lib/admin/api";
import styles from "../page.module.css";

export const dynamic = "force-dynamic";

export default async function AdminCandidateDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <AdminAccessGuard>
      <CandidateDetailContent id={id} />
    </AdminAccessGuard>
  );
}

async function CandidateDetailContent({ id }: { id: string }) {
  const { getToken } = await auth();
  const token = await getToken();
  if (!token) return <AdminErrorState message="Authentication required." />;

  let detail: Record<string, unknown> | null = null;
  let error: string | null = null;

  try {
    detail = await fetchAdminCandidateDetail(token, id) as unknown as Record<string, unknown>;
  } catch (err) {
    error = err instanceof AdminApiError ? err.message : "Could not load candidate details.";
  }

  if (error) return <AdminErrorState message={error} retryHref={`/admin/candidates/${id}`} />;
  if (!detail) return <AdminErrorState message="Candidate not found." />;

  const fields: { label: string; value: unknown }[] = [
    { label: "Name", value: detail.name },
    { label: "Email", value: detail.email },
    { label: "Phone", value: detail.phone },
    { label: "Headline", value: detail.headline },
    { label: "Bio", value: detail.bio },
    { label: "Verification status", value: detail.verificationStatus },
    { label: "Profile status", value: detail.profileStatus },
    { label: "Profile completion", value: detail.profileCompletion != null ? `${detail.profileCompletion}%` : null },
    { label: "Account status", value: detail.status },
    { label: "County", value: detail.countyId },
    { label: "Clerk user ID", value: detail.clerkUserId },
    { label: "Profile ID", value: detail.profileId },
    { label: "Created at", value: detail.createdAt ? new Date(detail.createdAt as string).toLocaleString() : null },
  ];

  return (
    <div className={styles.detail}>
      <Link href="/admin/candidates" style={{ display: "inline-flex", gap: "0.5rem", alignItems: "center", color: "var(--color-primary)" }}>
        <ArrowLeft size={16} aria-hidden="true" /> Back to candidates
      </Link>
      <AdminPageHeader eyebrow="TALENT LINK / ADMIN" title={String(detail.name ?? "Candidate")} lead="Full candidate profile — all fields visible to administrators." />
      <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
        <AdminActionButton label="Verify" variant="soft" action={{ type: "candidate.verify", id }} />
        <AdminActionButton label="Suspend" variant="outline" confirmPrompt="Suspend this candidate?" action={{ type: "candidate.suspend", id }} />
        <AdminActionButton label="Activate" variant="soft" action={{ type: "candidate.activate", id }} />
        <AdminActionButton label="Delete" variant="danger" confirmPrompt="Permanently delete this candidate?" action={{ type: "candidate.delete", id }} />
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