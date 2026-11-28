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

  return (
    <details className={styles.menu}>
      <summary>
        {viewer.role === "employer"
          ? t("nav.asEmployer")
          : viewer.role === "candidate"
            ? t("nav.asCandidate")
            : t("nav.accounts")}
      </summary>
      <div className={styles.menuPanel}>
        <SignedIn viewer={viewer} clerk={clerk} />
      </div>
    </details>
  );
}

function SignedOut() {
  return (
    <>
      <div className={styles.menuGroup}>
        <strong>{t("nav.forCandidates")}</strong>
        <Link href="/sign-in/candidate">{t("nav.candidateSignIn")}</Link>
        <Link href="/get-started/candidate">{t("nav.joinCandidate")}</Link>
      </div>
      <div className={styles.menuGroup}>
        <strong>{t("nav.forEmployers")}</strong>
        <Link href="/sign-in/employer">{t("nav.employerSignIn")}</Link>
        <Link href="/get-started/employer">{t("nav.joinEmployer")}</Link>
      </div>
    </>
  );
}

function SignedIn({ viewer, clerk }: { viewer: Viewer; clerk: boolean }) {
  const other = viewer.memberships.find((account) => account !== viewer.role);
  return (
    <>
      <div className={styles.menuGroup}>
        <strong>{viewer.name}</strong>
        {viewer.memberships.includes("candidate") ? (
          <Link href="/candidate/dashboard">{t("nav.candidateDashboard")}</Link>
        ) : (
          <Link href="/auth/candidate">{t("nav.findWork")}</Link>
        )}
        {viewer.memberships.includes("employer") ? (
          <Link href="/employer/dashboard">{t("nav.employerDashboard")}</Link>
        ) : (
          <Link href="/auth/employer">{t("nav.hireTalent")}</Link>
        )}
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
      {clerk ? null : (
        <form action={signOut}>
          <button type="submit">{t("nav.signOut")}</button>
        </form>
      )}
    </>
  );
}
