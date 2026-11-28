import Link from "next/link";
import { redirect } from "next/navigation";
import { Search as SearchIcon } from "lucide-react";
import shell from "@/components/shell.module.css";
import styles from "./page.module.css";
import { requireEmployer } from "@/lib/marketplace/accounts";
import { one } from "@/lib/marketplace/params";
import { getViewer, searchTalent } from "@/lib/marketplace/queries";
import { marketplace } from "@/lib/marketplace/store";
import { FilterSidebar, type FilterValues } from "@/components/ui/filter-sidebar";
import { CandidateCard } from "@/components/ui/candidate-card";
import { EmptyState } from "@/components/ui/empty-state";

export const dynamic = "force-dynamic";

export default async function EmployerSearchPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const viewer = await getViewer();
  const access = requireEmployer(viewer);
  if (!access.ok) {
    redirect(access.reason === "other-account" ? "/sign-in/employer" : "/get-started/employer");
  }

  const params = await searchParams;
  const filterValues: FilterValues = {
    q: one(params.q) ?? "",
    category: one(params.category) ?? "",
    field: one(params.field) ?? "",
    qualification: one(params.qualification) ?? "",
    county: one(params.county) ?? "",
    availability: one(params.availability) ?? "",
  };

  const people = await searchTalent(filterValues);
  const savedIds = new Set(await marketplace.savedCandidateIdsFor(viewer!.id));
  const hasActiveFilters = Object.values(filterValues).some(Boolean);

  return (
    <div className={styles.layout}>
      <FilterSidebar values={filterValues} action="/employer/search" />
      <div className={styles.main}>
        <div className={styles.header}>
          <h1 className={shell.title}>Find Talent</h1>
          <p className={shell.lead}>
            Search verified candidates across Kenya. Unlock contact details with your access package.
          </p>
        </div>

        <p className={styles.count}>
          {people.length === 1
            ? "1 candidate found"
            : `${people.length} candidates found`}
        </p>

        {people.length === 0 ? (
          <div className={styles.emptyState}>
            <EmptyState
              title={hasActiveFilters ? "No matching candidates" : "No candidates yet"}
              description={
                hasActiveFilters
                  ? "Try adjusting your filters to see more results."
                  : "Candidate profiles will appear here once published."
              }
              icon={<SearchIcon size={32} aria-hidden="true" />}
            />
            {hasActiveFilters ? (
              <Link href="/employer/search" className={styles.clearLink}>
                Clear all filters
              </Link>
            ) : null}
          </div>
        ) : (
          <div className={styles.grid}>
            {people.map((person) => (
              <CandidateCard
                key={person.id}
                person={person}
                href={`/employer/candidates/${person.id}`}
                saved={savedIds.has(person.id)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}