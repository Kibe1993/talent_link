import { redirect } from "next/navigation";
import shell from "@/components/shell.module.css";
import { DashboardLayout } from "@/components/shared/dashboard/DashboardLayout";
import { CANDIDATE_NAV_GROUPS, type DashboardUser } from "@/lib/dashboard-nav";
import { Card } from "@/components/ui/card";
import { requireCandidateAsync, accessRedirect } from "@/lib/marketplace/accounts";
import { getOptionalViewer, getCandidateAvatarUrl } from "@/lib/marketplace/queries";
import { logSurfaceRemoved } from "@/lib/marketplace/actions";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

export default async function CandidatePricingPage() {
  const viewer = await getOptionalViewer();
  const access = await requireCandidateAsync(viewer);
  if (!access.ok) redirect(accessRedirect("candidate", access.reason));

  await logSurfaceRemoved({ surface: "packages" });

  const avatarUrl = await getCandidateAvatarUrl();
  const dashboardUser: DashboardUser = { name: viewer!.name, role: "candidate", avatarUrl: avatarUrl ?? undefined };
  return (
    <DashboardLayout nav={CANDIDATE_NAV_GROUPS} user={dashboardUser}>
      <div className={styles.page}>
        <h1 className={shell.title}>Registration Fee</h1>
        <p className={shell.lead}>
          Packages are for employers only. As a candidate, you pay a one-time registration fee
          when signing up, which allows you to apply for jobs.
        </p>
        <section className={styles.section}>
          <Card>
            <h2 className={styles.sectionTitle}>One-time registration fee</h2>
            <p>
              Candidates pay a single, non-recurring registration fee at sign-up.
              This fee unlocks job applications. There are no recurring packages or subscriptions for candidates.
            </p>
            <p>
              Visit your dashboard to complete the registration fee payment if you haven&apos;t already.
            </p>
            <a className={styles.payButton} href="/candidate/dashboard">Go to dashboard</a>
          </Card>
        </section>
      </div>
    </DashboardLayout>
  );
}