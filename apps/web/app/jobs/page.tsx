import Link from "next/link";
import shell from "@/components/shell.module.css";
import { categoryTitle } from "@/lib/marketplace/catalog";
import { one } from "@/lib/marketplace/params";
import { listJobs } from "@/lib/marketplace/queries";
import { t } from "@/lib/messages";

export const dynamic = "force-dynamic";

export default async function JobsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const jobs = await listJobs();

  return (
    <div className={shell.page}>
      <h1 className={shell.title}>{t("jobs.title")}</h1>
      <p className={shell.lead}>{t("jobs.lead")}</p>
      {one(params.posted) === "1" ? <p className={shell.status}>{t("jobs.posted")}</p> : null}
      <p>
        <Link href="/jobs/new">{t("jobs.post")}</Link>
      </p>
      {jobs.length === 0 ? <p className={shell.note}>{t("jobs.empty")}</p> : null}
      {jobs.map((job) => (
        <article key={job.id} className={shell.panel}>
          <h2>{job.title}</h2>
          <p className={shell.note}>
            {job.employerName} · {categoryTitle(job.category)} · {job.field} · {job.qualification} · {job.county}
          </p>
          <p>{job.description}</p>
        </article>
      ))}
    </div>
  );
}
