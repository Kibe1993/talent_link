import Link from "next/link";
import shell from "@/components/shell.module.css";
import { categories, categoryTitle, counties } from "@/lib/marketplace/catalog";
import { one } from "@/lib/marketplace/params";
import { listJobs } from "@/lib/marketplace/queries";
import { employmentTypes } from "@/lib/marketplace/types";
import { getOptionalViewer } from "@/lib/marketplace/queries";
import { marketplace } from "@/lib/marketplace/store";
import { JobApplicationForm } from "@/components/JobApplicationForm";
import { t } from "@/lib/messages";
import styles from "./jobs.module.css";

export const dynamic = "force-dynamic";

export default async function JobsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const allJobs = await listJobs();
  const viewer = await getOptionalViewer();
  const appliedJobIds = viewer?.role === "candidate" ? new Set(await marketplace.applicationJobIdsFor(viewer.id)) : new Set<string>();
  const query = one(params.q).trim().toLocaleLowerCase();
  const category = one(params.category);
  const county = one(params.county);
  const employmentType = one(params.employmentType);
  const jobs = allJobs.filter((job) => {
    const matchesText = !query || [job.title, job.employerName, job.field, job.description].some((value) => value.toLocaleLowerCase().includes(query));
    return matchesText && (!category || job.category === category) && (!county || job.county === county) && (!employmentType || job.employmentType === employmentType);
  });

  return (
    <div className={shell.page}>
      <h1 className={shell.title}>{t("jobs.title")}</h1>
      <p className={shell.lead}>{t("jobs.lead")}</p>
      {one(params.posted) === "1" ? <p className={shell.status}>{t("jobs.posted")}</p> : null}
      <p className={styles.postLink}>
        <Link href="/jobs/new">{t("jobs.post")}</Link>
      </p>
      <form action="/jobs" className={styles.filters}>
        <label>Keywords<input name="q" defaultValue={one(params.q)} placeholder="Job title, employer, or skill" /></label>
        <label>Category<select name="category" defaultValue={category}><option value="">All categories</option>{categories.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
        <label>County<select name="county" defaultValue={county}><option value="">All counties</option>{counties.map((item) => <option key={item}>{item}</option>)}</select></label>
        <label>Work type<select name="employmentType" defaultValue={employmentType}><option value="">Any work type</option>{employmentTypes.map((item) => <option key={item} value={item}>{t("jobs.employmentTypes." + item)}</option>)}</select></label>
        <button type="submit">Search jobs</button>
        {query || category || county || employmentType ? <Link href="/jobs">Clear filters</Link> : null}
      </form>
      <p className={styles.resultCount}>{jobs.length} {jobs.length === 1 ? "opportunity" : "opportunities"}</p>
      {jobs.length === 0 ? <p className={shell.note}>{allJobs.length === 0 ? t("jobs.empty") : "No opportunities match those filters. Try another search."}</p> : null}
      {jobs.map((job) => (
        <article key={job.id} className={`${shell.panel} ${styles.job}`}>
          <h2>{job.title}</h2>
          <p className={shell.note}>
            {job.employerName} · {categoryTitle(job.category)} · {job.field} · {job.qualification} · {job.county} · {t("jobs.employmentTypes." + job.employmentType)}
          </p>
          <p>{job.description}</p>
          {job.skills.length ? <p><strong>Skills:</strong> {job.skills.join(", ")}</p> : null}
          <p><strong>Experience:</strong> {job.experienceMinYears}+ years</p>
          {job.applicationDeadline ? <p><strong>Apply by:</strong> {job.applicationDeadline}</p> : null}
          {viewer?.role === "candidate" ? (appliedJobIds.has(job.id) ? <p role="status">You have applied for this opportunity.</p> : <JobApplicationForm jobId={job.id} jobTitle={job.title} employerName={job.employerName} jobSkills={job.skills} jobQualification={job.qualification} jobExperienceMinYears={job.experienceMinYears} hasResumeOnFile={false} prefilledCvContent={null} />) : !viewer ? <p><Link href="/get-started/candidate">Create a candidate account to apply</Link></p> : null}
          {viewer?.role === "employer" && viewer.id === job.employerId ? <p><Link href={`/employer/jobs/${job.id}/applications`}>Review applications</Link></p> : null}
        </article>
      ))}
    </div>
  );
}
