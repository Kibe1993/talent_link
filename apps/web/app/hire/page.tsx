import { CandidateCard } from "@/components/ui/candidate-card";
import { FilterSidebar } from "@/components/ui/filter-sidebar";
import { EmptyState } from "@/components/ui/empty-state";
import { one } from "@/lib/marketplace/params";
import { getOptionalViewer, searchTalent } from "@/lib/marketplace/queries";
import { marketplace } from "@/lib/marketplace/store";
import { t } from "@/lib/messages";
import { requireRole } from "@/lib/server/auth/require-role";
import styles from "./hire.module.css";

export const dynamic = "force-dynamic";

export default async function HirePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireRole("employer");
  const params = await searchParams;
  const query = {
    q: one(params.q),
    category: one(params.category),
    field: one(params.field),
    qualification: one(params.qualification),
    county: one(params.county),
    availability: one(params.availability),
  };
  const people = await searchTalent(query);
  const viewer = await getOptionalViewer();
  const canSave = viewer?.role === "employer" && viewer.memberships.includes("employer");
  const savedIds = canSave ? new Set(await marketplace.savedCandidateIdsFor(viewer.id)) : new Set<string>();
  const search = new URLSearchParams(Object.entries(query).filter((entry): entry is [string, string] => Boolean(entry[1]))).toString();
  const returnTo = search ? `/hire?${search}` : "/hire";

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>{t("hire.title")}</h1>
        <p className={styles.lead}>{t("hire.lead")}</p>
      </header>
      <div className={styles.layout}>
        <FilterSidebar values={query} action="/hire" />
        <div className={styles.results}>
          <p className={styles.count}>
            {people.length === 1 ? `1 ${t("hire.one")}` : `${people.length} ${t("hire.count")}`}
          </p>
          {people.length === 0 ? (
            <EmptyState
              title="No talent found"
              description={t("hire.empty")}
              action={{ label: "Clear filters", href: "/hire" }}
            />
          ) : (
            <div className={styles.grid}>
              {people.map((person) => (
                <CandidateCard
                  key={person.id}
                  person={person}
                  canSave={canSave}
                  saved={savedIds.has(person.id)}
                  returnTo={returnTo}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
