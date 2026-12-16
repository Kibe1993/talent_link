import { SignIn } from "@clerk/nextjs";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SignInForm } from "@/components/SignInForm";
import { AccountDeleted } from "@/components/AccountDeleted";
import shell from "@/components/shell.module.css";
import { activateAccount } from "@/lib/marketplace/actions";
import { dashboardPath, isAccount } from "@/lib/marketplace/accounts";
import { clerkConfigured } from "@/lib/config";
import { getOptionalViewer } from "@/lib/marketplace/queries";
import { marketplace } from "@/lib/marketplace/store";
import { t } from "@/lib/messages";
import styles from "../../auth.module.css";

export default async function SignInPage({
  params,
  searchParams,
}: {
  params: Promise<{ "sign-in"?: string[] }>;
  searchParams: Promise<{ redirect_url?: string }>;
}) {
  const segments = (await params)["sign-in"] ?? [];
  const first = segments[0] ?? "";
  const account = isAccount(first) ? first : null;
  const { redirect_url: redirectUrl } = await searchParams;

  if (!account) {
    if (!redirectUrl) {
      const viewer = await getOptionalViewer();
      if (viewer?.role === "candidate") redirect("/candidate/dashboard");
      if (viewer?.role === "employer") redirect("/employer/dashboard");
      if (viewer?.isAdmin) redirect(redirectUrl ?? "/admin");
      if (viewer && !viewer.role) redirect("/get-started");
      if (!viewer && clerkConfigured) {
        const { auth } = await import("@clerk/nextjs/server");
        const { userId } = await auth();
        if (userId) {
          return <AccountDeleted />;
        }
      }
    }
    if (clerkConfigured) {
      return (
        <div className={styles.frame}>
          <SignIn fallbackRedirectUrl={redirectUrl ?? "/sign-in"} />
        </div>
      );
    }
    return (
      <div className={shell.page}>
        <h1 className={shell.title}>{t("auth.signInTitle")}</h1>
        <p className={shell.lead}>{t("auth.choose")}</p>
        <div className={shell.panel}>
          <p>
            <Link href="/sign-in/candidate">{t("nav.candidateSignIn")}</Link>
          </p>
          <p>
            <Link href="/sign-in/employer">{t("nav.employerSignIn")}</Link>
          </p>

        </div>
      </div>
    );
  }

  if (segments.length > 1 && segments[1] !== "continue") {
    if (!clerkConfigured) {
      redirect(`/sign-in/${account}`);
    }
    return (
      <div className={styles.frame}>
        <SignIn fallbackRedirectUrl="/" />
      </div>
    );
  }

  const viewer = await getOptionalViewer();
  if (!viewer) {
    if (clerkConfigured) {
      const { auth } = await import("@clerk/nextjs/server");
      const { userId } = await auth();
      if (userId) {
        return <AccountDeleted />;
      }
      redirect(`/?auth=sign-in&account=${account}`);
    }
    return (
      <div className={shell.page}>
        <h1 className={shell.title}>{account === "employer" ? t("nav.employerSignIn") : t("nav.candidateSignIn")}</h1>
        <div className={shell.panel}>
          <SignInForm account={account} showDemo={process.env.NODE_ENV !== "production"} />
        </div>
      </div>
    );
  }

  if (viewer.memberships.includes(account)) {
    await marketplace.resolveAccount(viewer.id, account);
    redirect(dashboardPath(account));
  }

  return (
    <div className={shell.page}>
      <h1 className={shell.title}>{account === "employer" ? t("nav.employerSignIn") : t("nav.candidateSignIn")}</h1>
      <p className={shell.lead}>{account === "employer" ? t("auth.missingEmployer") : t("auth.missingCandidate")}</p>
      <form className={shell.panel} action={activateAccount}>
        <input type="hidden" name="account" value={account} />
        <button type="submit">{account === "employer" ? t("auth.activateEmployer") : t("auth.activateCandidate")}</button>
      </form>
    </div>
  );
}
