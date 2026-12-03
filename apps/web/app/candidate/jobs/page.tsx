import { redirect } from "next/navigation";
import shell from "@/components/shell.module.css";
import { DashboardShell } from "@/components/shared/DashboardShell";
import { CANDIDATE_NAV } from "@/lib/dashboard-nav";
import { EmptyState } from "@/components/ui/empty-state";
import { JobApplicationForm } from "@/components/JobApplicationForm";
import { requireCandidate } from "@/lib/marketplace/accounts";
import { getViewer, listJobs } from "@/lib/marketplace/queries";
import { marketplace } from "@/lib/marketplace/store";

export const dynamic = "force-dynamic";

export default async function CandidateJobsPage() {
  const viewer = await getViewer();
  const access = requireCandidate(viewer);
  if (!access.ok) redirect(access.reason === "other-account" ? "/sign-in/candidate" : "/get-started/candidate");
  const jobs = await listJobs();
  const appliedJobIds = new Set(await marketplace.applicationJobIdsFor(viewer!.id));

  return (
    <DashboardShell items={CANDIDATE_NAV} name={viewer!.name}>
      <div className={shell.page}>
        <h1 className={shell.title}>Browse jobs</h1>
        <p className={shell.lead}>Find opportunities that match your skills and experience.</p>
        {jobs.length === 0 ? (
          <EmptyState
            title="No jobs available"
            description="Check back later for new opportunities."
          />
        ) : (
          jobs.map((job) => (
            <article key={job.id} className={shell.panel}>
              <h2>{job.title}</h2>
              <p className={shell.note}>{job.employerName} · {job.county}</p>
              <p>{job.description}</p>
              {appliedJobIds.has(job.id) ? (
                <p role="status">You have applied for this opportunity.</p>
              ) : (
                <JobApplicationForm jobId={job.id} />
              )}
            </article>
          ))
        )}
      </div>
    </DashboardShell>
  );
}