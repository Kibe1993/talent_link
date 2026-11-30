import Link from "next/link";
import { redirect } from "next/navigation";
import { LayoutDashboard, Search, Bookmark, KeyRound, Briefcase, CreditCard, Building2, Bell, Settings, LogOut } from "lucide-react";
import shell from "@/components/shell.module.css";
import { DashboardShell, type DashboardNavItem } from "@/components/shared/DashboardShell";
import styles from "./page.module.css";
import { requireEmployer } from "@/lib/marketplace/accounts";
import { one } from "@/lib/marketplace/params";
import { getViewer, searchTalent } from "@/lib/marketplace/queries";
import { marketplace } from "@/lib/marketplace/store";
import { recordSearchEvent } from "@/lib/marketplace/actions";
import { FilterSidebar, type FilterValues } from "@/components/ui/filter-sidebar";
import { CandidateCard } from "@/components/ui/candidate-card";
import { EmptyState } from "@/components/ui/empty-state";

export const dynamic = "force-dynamic";

const NAV_ITEMS: DashboardNavItem[] = [
  { href: "/employer/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/employer/search", label: "Search Talent", icon: Search },
  { href: "/employer/saved", label: "Saved Candidates", icon: Bookmark },
  { href: "/employer/unlocked", label: "Unlocked Contacts", icon: KeyRound },
  { href: "/jobs", label: "Job Listings", icon: Briefcase },
  { href: "/employer/payments", label: "Payments and Access", icon: CreditCard },
  { href: "/employer/profile", label: "Company Profile", icon: Building2 },
  { href: "/employer/notifications", label: "Notifications", icon: Bell },
  { href: "/account", label: "Settings", icon: Settings },
  { href: "/account", label: "Logout", icon: LogOut, pinned: true },
];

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
  const listView = one(params.view) === "list";

  if (hasActiveFilters) {
    const { category, field, qualification, county, availability } = filterValues;
    await recordSearchEvent(filterValues.q, { category, field, qualification, county, availability }, people.length);
  }

  return (
    <DashboardShell items={NAV_ITEMS} name={viewer!.name}>
      <div className={styles.layout}>
        <FilterSidebar values={filterValues} action="/employer/search" />
        <div className={styles.main}>
        <div className={styles.header}>
          <h1 className={shell.title}>Find Talent</h1>
          <p className={shell.lead}>
            Search verified candidates across Kenya. Unlock contact details with your access package.
          </p>
        </div>

        <div className={styles.resultsToolbar}>
          <p className={styles.count}>
            {people.length === 1 ? "1 candidate found" : `${people.length} candidates found`}
          </p>
          <div className={styles.viewToggle} aria-label="Results view">
            <Link href={`/employer/search?${new URLSearchParams({ ...filterValues, view: "grid" })}`} aria-current={!listView ? "page" : undefined} className={!listView ? styles.viewActive : undefined}>Grid</Link>
            <Link href={`/employer/search?${new URLSearchParams({ ...filterValues, view: "list" })}`} aria-current={listView ? "page" : undefined} className={listView ? styles.viewActive : undefined}>List</Link>
          </div>
        </div>

        {people.length === 0 ? (
          <div className={styles.emptyState}>
            <EmptyState
              title={hasActiveFilters ? "No matching candidates" : "No candidates yet"}
              description={
                hasActiveFilters
                  ? "Try adjusting your filters to see more results."
                  : "Candidate profiles will appear here once published."
              }
              icon={<Search size={32} aria-hidden="true" />}
            />
            {hasActiveFilters ? (
              <Link href="/employer/search" className={styles.clearLink}>
                Clear all filters
              </Link>
            ) : null}
          </div>
        ) : (
          <div className={listView ? styles.listGrid : styles.grid}>
            {people.map((person, index) => (
              <div key={person.id} className={index % 4 === 3 ? styles.featuredResult : undefined}>
                {index % 4 === 3 ? <span className={styles.topMatch}>Top Match</span> : null}
                <CandidateCard
                  person={person}
                  href={`/employer/candidates/${person.id}`}
                  saved={savedIds.has(person.id)}
                />
              </div>
            ))}
          </div>
        )}
        </div>
      </div>
    </DashboardShell>
  );
}
