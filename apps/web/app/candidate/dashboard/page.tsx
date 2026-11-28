import Link from "next/link";
import { redirect } from "next/navigation";
import shell from "@/components/shell.module.css";
import { requireCandidate } from "@/lib/marketplace/accounts";
import { getViewer, ownProfile } from "@/lib/marketplace/queries";
import { t } from "@/lib/messages";
import { one } from "@/lib/marketplace/params";
import { marketplace } from "@/lib/marketplace/store";

export const dynamic = "force-dynamic";

export default async function CandidateDashboardPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const viewer = await getViewer();
  const access = requireCandidate(viewer);
  if (!access.ok) {
    redirect(access.reason === "other-account" ? "/sign-in/candidate" : "/get-started/candidate");
  }

  const profile = await ownProfile(viewer!);
  const applications = await marketplace.applicationsForCandidate(viewer!.id);
  const params = await searchParams;

  return (
    <div className={shell.page}>
      <h1 className={shell.title}>{t("dash.candidateTitle")}</h1>
      <p className={shell.lead}>{t("dash.candidateLead")}</p>
      {one(params.applied) === "1" ? <p role="status" className={shell.status}>Your application has been submitted.</p> : null}
      <div className={shell.panel}>
        <p>{profile ? (profile.visible ? t("dash.visibleStatus") : t("dash.hiddenStatus")) : t("dash.profileMissing")}</p>
        <p>
          <Link href="/get-hired">{profile ? t("dash.editProfile") : t("dash.createProfile")}</Link>
        </p>
        <p>{profile?.resumeFile ? t("dash.resumeOnFile") : t("dash.resumeMissing")}</p>
        <p>{t("dash.visibility")}</p>
      </div>
      <div className={shell.panel}>
        <h2>Job applications</h2>
        {applications.length ? applications.map(({ application, job }) => <p key={application.id}>{job?.title ?? "Opportunity"} · {application.status} · {application.createdAt.slice(0, 10)}</p>) : <p>You have not applied for any opportunities yet.</p>}
        <p><Link href="/find-work">Browse opportunities</Link></p>
      </div>
      <p>
        <Link href="/account">{t("nav.account")}</Link>
      </p>
    </div>
  );
}
