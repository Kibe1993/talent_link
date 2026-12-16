import Link from "next/link";
import { redirect } from "next/navigation";
import shell from "@/components/shell.module.css";
import { DashboardLayout } from "@/components/shared/dashboard/DashboardLayout";
import { EMPLOYER_NAV_GROUPS, type DashboardUser } from "@/lib/dashboard-nav";
import { EmptyState } from "@/components/ui/empty-state";
import { requireEmployer, accessRedirect } from "@/lib/marketplace/accounts";
import { getOptionalViewer, listJobs, getEmployerAvatarUrl } from "@/lib/marketplace/queries";

export const dynamic = "force-dynamic";

export default async function EmployerJobsPage() {
  const viewer = await getOptionalViewer();
  const access = requireEmployer(viewer);
  if (!access.ok) redirect(accessRedirect("employer", access.reason));
  const jobs = (await listJobs()).filter((job) => job.employerId === viewer!.id);

  const avatarUrl = await getEmployerAvatarUrl(viewer!.id);
  const dashboardUser: DashboardUser = { name: viewer!.name, role: "employer", avatarUrl: avatarUrl ?? undefined };
  return (
    <DashboardLayout nav={EMPLOYER_NAV_GROUPS} user={dashboardUser}>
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
    </DashboardLayout>
  );
}