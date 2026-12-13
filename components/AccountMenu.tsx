import Link from "next/link";
import { resolveAccount, signOut } from "@/lib/marketplace/actions";
import { t } from "@/lib/messages";
import type { Viewer } from "@/lib/marketplace/types";
import styles from "./SiteHeader.module.css";

export function AccountMenu({
  viewer,
  clerk,
}: {
  viewer: Viewer | null;
  clerk: boolean;
}) {
  if (!viewer) {
    return (
      <div className={styles.actions}>
        <Link className={styles.signIn} href="/sign-in">
          {t("nav.signIn")}
        </Link>
        <Link className={styles.getStarted} href="/get-started">
          {t("nav.getStarted")}
        </Link>
      </div>
    );
  }

  const dashboardHref = viewer.isAdmin
    ? "/admin"
    : viewer.role === "employer"
      ? "/employer/dashboard"
      : "/candidate/dashboard";

  const dashboardLabel = viewer.isAdmin
    ? t("nav.admin")
    : t("nav.dashboard");

  return (
    <div className={styles.actions}>
      <Link className={styles.dashboard} href={dashboardHref}>
        {dashboardLabel}
      </Link>
      {!clerk ? (
        <details className={styles.menu}>
          <summary>{viewer.name}</summary>
          <div className={styles.menuPanel}>
            <SignedIn viewer={viewer} />
          </div>
        </details>
      ) : null}
    </div>
  );
}

function SignedIn({ viewer }: { viewer: Viewer }) {
  const other = viewer.memberships.find((account) => account !== viewer.role);
  const canJoinCandidate = viewer.isAdmin || viewer.role !== "employer";
  const canJoinEmployer = viewer.isAdmin || viewer.role !== "candidate";
  return (
    <>
      <div className={styles.menuGroup}>
        <strong>{viewer.name}</strong>
        {viewer.memberships.includes("candidate") ? (
          <Link href="/candidate/dashboard">{t("nav.candidateDashboard")}</Link>
        ) : canJoinCandidate ? (
          <Link href="/auth/candidate">{t("nav.findWork")}</Link>
        ) : null}
        {viewer.memberships.includes("employer") ? (
          <Link href="/employer/dashboard">{t("nav.employerDashboard")}</Link>
        ) : canJoinEmployer ? (
          <Link href="/auth/employer">{t("nav.hireTalent")}</Link>
        ) : null}
        <Link href="/account">{t("nav.account")}</Link>
      </div>
      {other ? (
        <form action={resolveAccount}>
          <input type="hidden" name="account" value={other} />
          <button type="submit">
            {other === "employer"
              ? t("nav.switchEmployer")
              : t("nav.switchCandidate")}
          </button>
        </form>
      ) : null}
      <form action={signOut}>
        <button type="submit">{t("nav.signOut")}</button>
      </form>
    </>
  );
}
