import Link from "next/link";
import { redirect } from "next/navigation";
import { EmployerProfileForm } from "@/components/EmployerProfileForm";
import shell from "@/components/shell.module.css";
import { requireEmployer } from "@/lib/marketplace/accounts";
import { employerReadiness } from "@/lib/marketplace/onboarding";
import { one } from "@/lib/marketplace/params";
import { getViewer, listJobs } from "@/lib/marketplace/queries";
import { marketplace } from "@/lib/marketplace/store";
import { t } from "@/lib/messages";

export const dynamic = "force-dynamic";

export default async function EmployerDashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const viewer = await getViewer();
  const access = requireEmployer(viewer);
  if (!access.ok) {
    redirect(access.reason === "other-account" ? "/sign-in/employer" : "/get-started/employer");
  }

  const saved = one((await searchParams).saved) === "1";
  const profile = await marketplace.employerProfile(viewer!.id);
  const payments = await marketplace.paymentsFor(viewer!.id);
  const jobs = (await listJobs()).filter((job) => job.employerId === viewer!.id);

  return (
    <div className={shell.page}>
      <h1 className={shell.title}>{t("dash.employerTitle")}</h1>
      <p className={shell.lead}>{t("dash.employerLead")}</p>
      {saved ? <p className={shell.status}>{t("employer.saved")}</p> : null}
      <div className={shell.panel}>
        <h2>{t("dash.employerProfile")}</h2>
        <p>Company profile {employerReadiness(profile ?? { organization: "", county: "", about: "" }).percent}% complete. This is separate from your subscription.</p>
        <p>
          <Link href="/employer/profile">{t("dash.editProfile")}</Link>
        </p>
        <h2>{t("dash.subscription")}</h2>
        <p>
          {viewer!.subscribed
            ? `${viewer!.plan} until ${viewer!.subscriptionExpiresAt?.slice(0, 10) ?? ""}`
            : t("dash.noSubscription")}
        </p>
        <p>{t("dash.contactRule")}</p>
        <p>
          <Link href="/packages">{t("account.packages")}</Link>
        </p>
      </div>
      <div className={shell.panel}>
        <h2>{t("dash.findTalent")}</h2>
        <p>
          <Link href="/hire">{t("nav.hire")}</Link>
        </p>
        <p><Link href="/employer/saved">{t("dash.savedCandidates")}</Link></p>
      </div>
      <div className={shell.panel}>
        <h2>{t("dash.jobs")}</h2>
        {jobs.length === 0 ? <p>{t("dash.noJobs")}</p> : jobs.map((job) => <p key={job.id}>{job.title} · <Link href={`/employer/jobs/${job.id}/applications`}>Review applications</Link></p>)}
        <p>
          <Link href="/jobs/new">{t("home.postJob")}</Link>
        </p>
      </div>
      <div className={shell.panel}>
        <h2>{t("dash.payments")}</h2>
        {payments.length === 0 ? <p>{t("dash.noPayments")}</p> : null}
        {payments.map((payment) => (
          <p key={payment.id}>
            {payment.createdAt.slice(0, 10)} · {payment.plan} · {payment.status} · KES {payment.amount}
          </p>
        ))}
        <p><Link href="/employer/payments">View payment history</Link></p>
      </div>
      <div className={shell.panel}>
        <h2>{t("dash.employerProfile")}</h2>
        <EmployerProfileForm organization={profile?.organization ?? ""} county={profile?.county ?? ""} about={profile?.about ?? ""} />
      </div>
      <p>
        <Link href="/account">{t("nav.account")}</Link>
      </p>
    </div>
  );
}
