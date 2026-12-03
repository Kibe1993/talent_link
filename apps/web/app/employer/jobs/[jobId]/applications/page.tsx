import { notFound, redirect } from "next/navigation";
import shell from "@/components/shell.module.css";
import { reviewJobApplication } from "@/lib/marketplace/actions";
import { requireEmployer } from "@/lib/marketplace/accounts";
import { one } from "@/lib/marketplace/params";
import { getViewer } from "@/lib/marketplace/queries";
import { marketplace } from "@/lib/marketplace/store";
import styles from "./applications.module.css";
import { DashboardShell } from "@/components/shared/DashboardShell";
import { EMPLOYER_NAV } from "@/lib/dashboard-nav";

export const dynamic = "force-dynamic";

export default async function EmployerJobApplicationsPage({
  params,
  searchParams,
}: {
  params: Promise<{ jobId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const viewer = await getViewer();
  const access = requireEmployer(viewer);
  if (!access.ok) redirect(access.reason === "other-account" ? "/sign-in/employer" : "/get-started/employer");
  const { jobId } = await params;
  const [jobs, applications, query] = await Promise.all([marketplace.jobs(), marketplace.applicationsForEmployer(viewer!), searchParams]);
  const job = jobs.find((item) => item.id === jobId && item.employerId === viewer!.id);
  if (!job || applications === null) notFound();
  const forJob = applications.filter((item) => item.application.jobId === jobId);

  return (
    <DashboardShell items={EMPLOYER_NAV} name={viewer!.name}>
      <div className={shell.page}>
      <h1 className={shell.title}>Applications for {job.title}</h1>
      <p className={shell.lead}>Review candidate-submitted applications for this opportunity.</p>
      {one(query.updated) === "1" ? <p role="status" className={shell.status}>Application status updated.</p> : null}
      {forJob.length === 0 ? <p className={shell.note}>No applications have been submitted yet.</p> : forJob.map(({ application }) => <article className={styles.application} key={application.id}>
        <div className={styles.header}><div><h2>{application.candidateName}</h2><p>{application.candidateHeadline}</p></div><span data-status={application.status}>{application.status}</span></div>
        <p className={styles.message}>{application.message}</p>
        <p className={styles.date}>Submitted {new Date(application.createdAt).toLocaleDateString("en-KE")}</p>
        <div className={styles.actions}>
          {application.status !== "reviewed" ? <form action={reviewJobApplication}><input type="hidden" name="applicationId" value={application.id} /><input type="hidden" name="jobId" value={jobId} /><input type="hidden" name="status" value="reviewed" /><button type="submit">Mark reviewed</button></form> : null}
          {application.status !== "declined" ? <form action={reviewJobApplication}><input type="hidden" name="applicationId" value={application.id} /><input type="hidden" name="jobId" value={jobId} /><input type="hidden" name="status" value="declined" /><button type="submit">Decline</button></form> : null}
        </div>
      </article>)}
      </div>
    </DashboardShell>
  );
}
