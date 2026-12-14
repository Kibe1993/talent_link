import { redirect } from "next/navigation";
import Link from "next/link";
import { Search, SlidersHorizontal, X } from "lucide-react";
import shell from "@/components/shell.module.css";
import { DashboardLayout } from "@/components/shared/dashboard/DashboardLayout";
import { CANDIDATE_NAV_GROUPS, type DashboardUser } from "@/lib/dashboard-nav";
import { EmptyState } from "@/components/ui/empty-state";
import { JobCard } from "@/components/ui/job-card";
import { requireCandidateAsync, accessRedirect } from "@/lib/marketplace/accounts";
import { getOptionalViewer, listJobs, getCandidateAvatarUrl } from "@/lib/marketplace/queries";
import { categories, counties } from "@/lib/marketplace/catalog";
import { employmentTypes } from "@/lib/marketplace/types";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

const employmentLabels: Record<string, string> = {
  "full-time": "Full Time",
  "part-time": "Part Time",
  contract: "Contract",
  casual: "Casual",
  internship: "Internship",
  attachment: "Attachment",
};

function one(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function CandidateJobsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const viewer = await getOptionalViewer();
  const access = await requireCandidateAsync(viewer);
  if (!access.ok) redirect(accessRedirect("candidate", access.reason));

  const q = one(params.q)?.trim().toLowerCase() ?? "";
  const categoryFilter = one(params.category) ?? "";
  const countyFilter = one(params.county) ?? "";
  const typeFilter = one(params.type) ?? "";

  const allJobs = await listJobs();
  const jobs = allJobs.filter((job) => {
    if (categoryFilter && job.category !== categoryFilter) return false;
    if (countyFilter && job.county !== countyFilter) return false;
    if (typeFilter && job.employmentType !== typeFilter) return false;
    if (q) {
      const haystack = `${job.title} ${job.description} ${job.skills.join(" ")} ${job.field} ${job.employerName}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  const hasFilters = Boolean(q || categoryFilter || countyFilter || typeFilter);

  const avatarUrl = await getCandidateAvatarUrl();
  const dashboardUser: DashboardUser = { name: viewer!.name, role: "candidate", avatarUrl: avatarUrl ?? undefined };
  return (
    <DashboardLayout nav={CANDIDATE_NAV_GROUPS} user={dashboardUser}>
      <div className={shell.page}>
        <h1 className={shell.title}>Browse jobs</h1>
        <p className={shell.lead}>Find opportunities that match your skills and experience.</p>

        <form className={styles.filters} method="get" action="/candidate/jobs">
          <div className={styles.searchBox}>
            <Search size={18} aria-hidden="true" />
            <input
              type="search"
              name="q"
              defaultValue={q}
              placeholder="Search by title, skill, or keyword"
              className={styles.searchInput}
            />
          </div>
          <div className={styles.selectRow}>
            <select name="category" defaultValue={categoryFilter} className={styles.select}>
              <option value="">All categories</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
            <select name="county" defaultValue={countyFilter} className={styles.select}>
              <option value="">All counties</option>
              {counties.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select name="type" defaultValue={typeFilter} className={styles.select}>
              <option value="">All types</option>
              {employmentTypes.map((t) => <option key={t} value={t}>{employmentLabels[t] ?? t}</option>)}
            </select>
            <button type="submit" className={styles.filterBtn}>
              <SlidersHorizontal size={16} aria-hidden="true" /> Filter
            </button>
            {hasFilters ? (
              <Link href="/candidate/jobs" className={styles.clearBtn}>
                <X size={16} aria-hidden="true" /> Clear
              </Link>
            ) : null}
          </div>
        </form>

        <p className={styles.resultCount}>
          {jobs.length} {jobs.length === 1 ? "opportunity" : "opportunities"} found
        </p>

        {jobs.length === 0 ? (
          <EmptyState
            title={hasFilters ? "No matching jobs" : "No jobs available"}
            description={hasFilters ? "Try adjusting your filters to see more results." : "Check back later for new opportunities."}
            action={hasFilters ? { label: "Clear filters", href: "/candidate/jobs" } : undefined}
          />
        ) : (
          <div className={styles.grid}>
            {jobs.map((job) => <JobCard key={job.id} job={job} />)}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}