import Link from "next/link";
import shell from "@/components/shell.module.css";
import { DashboardLayout } from "@/components/shared/dashboard/DashboardLayout";
import { EMPLOYER_NAV_GROUPS, type DashboardUser } from "@/lib/dashboard-nav";
import { JobForm } from "@/components/JobForm";
import { requireEmployer } from "@/lib/marketplace/accounts";
import { getOptionalViewer, getEmployerAvatarUrl } from "@/lib/marketplace/queries";

export const dynamic = "force-dynamic";

export default async function NewEmployerJobPage() {
  const viewer = await getOptionalViewer();
  const access = requireEmployer(viewer);

  const avatarUrl = viewer ? await getEmployerAvatarUrl(viewer.id) : null;
  const dashboardUser: DashboardUser = { name: viewer?.name ?? "Employer", role: "employer", avatarUrl: avatarUrl ?? undefined };
  return (
    <DashboardLayout nav={EMPLOYER_NAV_GROUPS} user={dashboardUser}>
      <div className={shell.page}>
        <h1 className={shell.title}>Post a job</h1>
        <p className={shell.lead}>Create a new opportunity for candidates to apply.</p>
        {!access.ok ? (
          <div className={shell.panel}>
            <p className={shell.note}>
              Could not verify your session. Please refresh the page or{" "}
              <Link href="/employer/dashboard" className={shell.textLink}>return to dashboard</Link>.
            </p>
          </div>
        ) : (
          <div className={shell.panel}>
            <JobForm />
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}