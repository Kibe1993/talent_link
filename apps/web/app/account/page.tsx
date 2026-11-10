import Link from "next/link";
import shell from "@/components/shell.module.css";
import { getViewer } from "@/lib/marketplace/queries";
import { t } from "@/lib/messages";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const viewer = await getViewer();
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
          <dd>{viewer.role}</dd>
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
        {viewer.role === "candidate" ? <Link href="/get-hired">{t("account.profile")}</Link> : null}{" "}
        {viewer.role === "employer" ? <Link href="/hire">{t("account.hire")}</Link> : null}{" "}
        {viewer.role === "employer" ? <Link href="/packages">{t("account.packages")}</Link> : null}
      </p>
    </div>
  );
}
