import Link from "next/link";
import { AuthLink } from "@/components/AuthLink";
import { CandidateOnboarding } from "@/components/CandidateOnboarding";
import shell from "@/components/shell.module.css";
import { getOptionalViewer, ownProfile } from "@/lib/marketplace/queries";
import { marketplace } from "@/lib/marketplace/store";
import { t } from "@/lib/messages";

export const dynamic = "force-dynamic";

export default async function GetHiredPage() {
  const viewer = await getOptionalViewer();
  const profile = viewer && viewer.role === "candidate" ? await ownProfile(viewer) : null;

  return (
    <div className={shell.page}>
      <h1 className={shell.title}>{t("profile.title")}</h1>
      <p className={shell.lead}>{t("profile.lead")}</p>
      {!viewer ? (
        <p className={shell.panel}>
          <AuthLink mode="sign-up" role="candidate" href="/get-started?role=candidate" className={shell.textLink}>
            {t("auth.createAccount")}
          </AuthLink>
        </p>
      ) : viewer.role !== "candidate" ? (
        <p className={shell.panel}>
          {t("profile.employer")}{" "}
          <Link href={viewer.memberships.includes("candidate") ? "/sign-in/candidate" : "/get-started/candidate"}>
            {viewer.memberships.includes("candidate") ? t("nav.switchCandidate") : t("auth.activateCandidate")}
          </Link>
        </p>
      ) : (
        <div className={shell.panel}>
          <CandidateOnboarding
            name={viewer.name}
            email={viewer.email}
            headline={profile?.headline ?? ""}
            phone={profile?.phone ?? ""}
            bio={profile?.bio ?? ""}
            years={profile?.years ?? 1}
            draft={profile?.details ?? (await marketplace.candidateDraft(viewer.id))}
          />
        </div>
      )}
    </div>
  );
}
