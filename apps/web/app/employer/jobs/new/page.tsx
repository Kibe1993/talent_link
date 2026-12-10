import Link from "next/link";
import shell from "@/components/shell.module.css";
import { DashboardShell } from "@/components/shared/DashboardShell";
import { EMPLOYER_NAV } from "@/lib/dashboard-nav";
import { JobForm } from "@/components/JobForm";
import { requireEmployer } from "@/lib/marketplace/accounts";
import { getOptionalViewer } from "@/lib/marketplace/queries";

export const dynamic = "force-dynamic";

export default async function NewEmployerJobPage() {
  const viewer = await getOptionalViewer();
  const access = requireEmployer(viewer);

  return (
    <DashboardShell items={EMPLOYER_NAV} name={viewer?.name ?? "Employer"}>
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
    </DashboardShell>
  );
}