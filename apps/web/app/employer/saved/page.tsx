import { redirect } from "next/navigation";
import { TalentCard } from "@/components/TalentCard";
import shell from "@/components/shell.module.css";
import { requireEmployer } from "@/lib/marketplace/accounts";
import { one } from "@/lib/marketplace/params";
import { getViewer } from "@/lib/marketplace/queries";
import { marketplace } from "@/lib/marketplace/store";
import { toCard } from "@/lib/marketplace/access";
import styles from "../../hire/hire.module.css";

export const dynamic = "force-dynamic";

export default async function SavedCandidatesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const viewer = await getViewer();
  const access = requireEmployer(viewer);
  if (!access.ok) redirect(access.reason === "other-account" ? "/sign-in/employer" : "/get-started/employer");
  const params = await searchParams;
  const saved = await marketplace.savedProfilesFor(viewer!.id);

  return (
    <div className={shell.page}>
      <h1 className={shell.title}>Saved candidates</h1>
      <p className={shell.lead}>Candidates you have saved while browsing talent.</p>
      {one(params.saved) === "0" ? <p className={shell.status}>Candidate removed from your saved list.</p> : null}
      {one(params.saveError) === "0" ? <p className={shell.note}>That candidate could not be updated. Refresh and try again.</p> : null}
      {saved.length === 0 ? (
        <p className={shell.note}>You have not saved any candidates yet. Browse talent to build your list.</p>
      ) : (
        <div className={styles.grid}>
          {saved.map((profile) => <TalentCard key={profile.id} person={toCard(profile)} canSave saved returnTo="/employer/saved" />)}
        </div>
      )}
    </div>
  );
}
