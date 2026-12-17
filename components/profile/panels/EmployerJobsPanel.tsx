import Link from "next/link";
import shell from "@/components/shell.module.css";
import { EmptyState } from "@/components/ui/empty-state";
import { getOptionalViewer, listJobs } from "@/lib/marketplace/queries";

type Viewer = NonNullable<Awaited<ReturnType<typeof getOptionalViewer>>>;

export async function EmployerJobsPanel({ viewer }: { viewer: Viewer }) {
  const jobs = (await listJobs()).filter((job) => job.employerId === viewer.id);

  return (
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
  );
}