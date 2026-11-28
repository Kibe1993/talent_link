import { redirect } from "next/navigation";
import { CandidateOnboarding } from "@/components/CandidateOnboarding";
import shell from "@/components/shell.module.css";
import { requireCandidate } from "@/lib/marketplace/accounts";
import { getViewer, ownProfile } from "@/lib/marketplace/queries";

export const dynamic = "force-dynamic";

export default async function CandidateProfilePage() {
  const viewer = await getViewer();
  const access = requireCandidate(viewer);
  if (!access.ok) {
    redirect("/auth/candidate");
  }
  const profile = await ownProfile(viewer!);
  return (
    <div className={shell.page}>
      <h1 className={shell.title}>Edit your profile</h1>
      <CandidateOnboarding
        name={profile?.name ?? viewer!.name}
        email={profile?.email ?? viewer!.email}
        headline={profile?.headline ?? ""}
        phone={profile?.phone ?? ""}
        bio={profile?.bio ?? ""}
        years={profile?.years ?? 1}
        draft={profile?.details ?? (await (await import("@/lib/marketplace/store")).marketplace.candidateDraft(viewer!.id))}
      />
    </div>
  );
}
