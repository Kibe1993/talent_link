import { CandidateCard } from "@/components/ui/candidate-card";
import { EmptyState } from "@/components/ui/empty-state";
import shell from "@/components/shell.module.css";
import { one } from "@/lib/marketplace/params";
import { getOptionalViewer } from "@/lib/marketplace/queries";
import { marketplace } from "@/lib/marketplace/store";
import { toCard } from "@/lib/marketplace/access";
import styles from "@/app/employer/saved/page.module.css";

type Viewer = NonNullable<Awaited<ReturnType<typeof getOptionalViewer>>>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export async function EmployerSavedPanel({
  viewer,
  searchParams,
}: {
  viewer: Viewer;
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const saved = await marketplace.savedProfilesFor(viewer.id);

  return (
    <div className={shell.page}>
      <h1 className={shell.title}>Saved candidates</h1>
      <p className={shell.lead}>Candidates you have saved while browsing talent.</p>
      {one(params.saved) === "0" ? <p className={shell.status}>Candidate removed from your saved list.</p> : null}
      {one(params.saveError) === "0" ? <p className={shell.note}>That candidate could not be updated. Refresh and try again.</p> : null}
      {saved.length === 0 ? (
        <EmptyState
          title="No saved candidates yet"
          description="Browse talent and save candidates to build your list."
          action={{ label: "Find talent", href: "/profile?modal=search" }}
        />
      ) : (
        <div className={styles.grid}>
          {saved.map((profile) => (
            <CandidateCard
              key={profile.id}
              person={toCard(profile)}
              href={`/employer/candidates/${profile.id}`}
              verificationStatus={profile.verificationStatus ?? "unverified"}
              premiumCategory={profile.premiumCategory ?? "none"}
              saved
            />
          ))}
        </div>
      )}
    </div>
  );
}