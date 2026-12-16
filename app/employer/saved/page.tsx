import { redirect } from "next/navigation";
import { CandidateCard } from "@/components/ui/candidate-card";
import { EmptyState } from "@/components/ui/empty-state";
import shell from "@/components/shell.module.css";
import { requireEmployer, accessRedirect } from "@/lib/marketplace/accounts";
import { one } from "@/lib/marketplace/params";
import { getOptionalViewer, getEmployerAvatarUrl } from "@/lib/marketplace/queries";
import { marketplace } from "@/lib/marketplace/store";
import { toCard } from "@/lib/marketplace/access";
import styles from "./page.module.css";
import { DashboardLayout } from "@/components/shared/dashboard/DashboardLayout";
import { EMPLOYER_NAV_GROUPS, type DashboardUser } from "@/lib/dashboard-nav";

export const dynamic = "force-dynamic";

export default async function SavedCandidatesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const viewer = await getOptionalViewer();
  const access = requireEmployer(viewer);
  if (!access.ok) redirect(accessRedirect("employer", access.reason));
  const params = await searchParams;
  const saved = await marketplace.savedProfilesFor(viewer!.id);

  const avatarUrl = await getEmployerAvatarUrl(viewer!.id);
  const dashboardUser: DashboardUser = { name: viewer!.name, role: "employer", avatarUrl: avatarUrl ?? undefined };
  return (
    <DashboardLayout nav={EMPLOYER_NAV_GROUPS} user={dashboardUser}>
      <div className={shell.page}>
      <h1 className={shell.title}>Saved candidates</h1>
      <p className={shell.lead}>Candidates you have saved while browsing talent.</p>
      {one(params.saved) === "0" ? <p className={shell.status}>Candidate removed from your saved list.</p> : null}
      {one(params.saveError) === "0" ? <p className={shell.note}>That candidate could not be updated. Refresh and try again.</p> : null}
      {saved.length === 0 ? (
        <EmptyState
          title="No saved candidates yet"
          description="Browse talent and save candidates to build your list."
          action={{ label: "Find talent", href: "/employer/search" }}
        />
      ) : (
        <div className={styles.grid}>
          {saved.map((profile) => (
            <CandidateCard
              key={profile.id}
              person={toCard(profile)}
              href={`/employer/candidates/${profile.id}`}
              verificationStatus={profile.verificationStatus ?? "unverified"}
              premiumCategory={profile.premiumCategory ?? "none"}
              saved
            />
          ))}
        </div>
      )}
      </div>
    </DashboardLayout>
  );
}
