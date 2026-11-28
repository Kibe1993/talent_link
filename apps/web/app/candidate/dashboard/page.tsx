import Link from "next/link";
import { redirect } from "next/navigation";
import shell from "@/components/shell.module.css";
import { requireCandidate } from "@/lib/marketplace/accounts";
import { candidateReadiness } from "@/lib/marketplace/onboarding";
import { getViewer, ownProfile } from "@/lib/marketplace/queries";
import { t } from "@/lib/messages";

export const dynamic = "force-dynamic";

export default async function CandidateDashboardPage() {
  const viewer = await getViewer();
  const access = requireCandidate(viewer);
  if (!access.ok) {
    redirect(access.reason === "other-account" ? "/sign-in/candidate" : "/get-started/candidate");
  }

  const profile = await ownProfile(viewer!);
  const readiness = profile ? candidateReadiness(profile) : null;

  return (
    <div className={shell.page}>
      <h1 className={shell.title}>{t("dash.candidateTitle")}</h1>
      <p className={shell.lead}>{t("dash.candidateLead")}</p>
      <div className={shell.panel}>
        <p>{profile ? t("dash.profileLive") : t("dash.profileMissing")}</p>
        {readiness ? (
          <p>
            Profile completion {readiness.percent}%. {readiness.ready ? "Essential sections are ready for future matching." : "Add a headline, summary, and at least one skill before treating this profile as ready."}
          </p>
        ) : null}
        <p>
          <Link href="/candidate/profile">{profile ? t("dash.editProfile") : t("dash.createProfile")}</Link>
        </p>
        <p>{profile?.resumeFile ? t("dash.resumeOnFile") : t("dash.resumeMissing")}</p>
        <p>{t("dash.visibility")}</p>
      </div>
      <div className={shell.panel}>
        <h2>{t("dash.planned")}</h2>
        <p>{t("dash.candidatePlanned")}</p>
      </div>
      <p>
        <Link href="/account">{t("nav.account")}</Link>
      </p>
    </div>
  );
}
