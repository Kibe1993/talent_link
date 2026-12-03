import Link from "next/link";
import { redirect } from "next/navigation";
import shell from "@/components/shell.module.css";
import { DashboardShell } from "@/components/shared/DashboardShell";
import { EMPLOYER_NAV } from "@/lib/dashboard-nav";
import { EmptyState } from "@/components/ui/empty-state";
import { requireEmployer } from "@/lib/marketplace/accounts";
import { getViewer, listJobs } from "@/lib/marketplace/queries";

export const dynamic = "force-dynamic";

export default async function EmployerJobsPage() {
  const viewer = await getViewer();
  const access = requireEmployer(viewer);
  if (!access.ok) redirect(access.reason === "other-account" ? "/sign-in/employer" : "/get-started/employer");
  const jobs = (await listJobs()).filter((job) => job.employerId === viewer!.id);

  return (
    <DashboardShell items={EMPLOYER_NAV} name={viewer!.name}>
      <div className={shell.page}>
        <h1 className={shell.title}>Job listings</h1>
        <p className={shell.lead}>Manage your posted opportunities and review applications.</p>
        <p>
          <Link href="/employer/jobs/new">Post a job</Link>
        </p>
        {jobs.length === 0 ? (
          <EmptyState
            title="No job listings yet"
            description="Post a job to start receiving applications from candidates."
            action={{ label: "Post a job", href: "/employer/jobs/new" }}
          />
        ) : (
          <ul>
            {jobs.map((job) => (
              <li key={job.id}>
                <Link href={`/employer/jobs/${job.id}/applications`}>{job.title}</Link>
                <span> · {job.createdAt.slice(0, 10)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </DashboardShell>
  );
}