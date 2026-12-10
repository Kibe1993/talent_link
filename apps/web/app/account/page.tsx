import Link from "next/link";
import shell from "@/components/shell.module.css";
import { getOptionalViewer } from "@/lib/marketplace/queries";
import { t } from "@/lib/messages";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const viewer = await getOptionalViewer();
  if (!viewer) {
    redirect("/sign-in");
  }

  return (
    <div className={shell.page}>
      <h1 className={shell.title}>{t("account.title")}</h1>
      <dl className={shell.panel}>
        <div>
          <dt>{t("auth.name")}</dt>
          <dd>{viewer.name}</dd>
        </div>
        <div>
          <dt>{t("account.email")}</dt>
          <dd>{viewer.email}</dd>
        </div>
        <div>
          <dt>{t("account.role")}</dt>
          <dd>{viewer.role ?? t("account.none")}</dd>
        </div>
        <div>
          <dt>{t("nav.accounts")}</dt>
          <dd>{viewer.memberships.join(", ") || t("account.none")}</dd>
        </div>
        <div>
          <dt>{t("account.package")}</dt>
          <dd>
            {viewer.plan ?? t("account.none")}
            {viewer.subscriptionExpiresAt ? ` until ${viewer.subscriptionExpiresAt.slice(0, 10)}` : ""}
          </dd>
        </div>
      </dl>
      <p>
        {viewer.memberships.includes("candidate") ? <Link href="/candidate/dashboard">{t("nav.candidateDashboard")}</Link> : null}{" "}
        {viewer.memberships.includes("employer") ? <Link href="/employer/dashboard">{t("nav.employerDashboard")}</Link> : null}
        {viewer.accountReview ? <span>{t("auth.missingCandidate")}</span> : null}
      </p>
    </div>
  );
}
