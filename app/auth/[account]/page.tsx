import { SignIn } from "@clerk/nextjs";
import { notFound, redirect } from "next/navigation";
import { RegisterForm } from "@/components/RegisterForm";
import { SignInForm } from "@/components/SignInForm";
import { AccountDeleted } from "@/components/AccountDeleted";
import shell from "@/components/shell.module.css";
import { dashboardPath, isAccount } from "@/lib/marketplace/accounts";
import { clerkConfigured } from "@/lib/config";
import { getOptionalViewer } from "@/lib/marketplace/queries";
import { marketplace } from "@/lib/marketplace/store";
import styles from "./auth.module.css";

export default async function AuthAccountPage({ params }: { params: Promise<{ account: string }> }) {
  const account = (await params).account;
  if (!isAccount(account)) {
    notFound();
  }
  const viewer = await getOptionalViewer();
  if (viewer) {
    if (viewer.memberships.includes(account)) {
      await marketplace.resolveAccount(viewer.id, account);
      redirect(dashboardPath(account));
    }
    if (viewer.role && viewer.role !== account) {
      if (viewer.memberships.includes(viewer.role)) {
        redirect(dashboardPath(viewer.role));
      }
      redirect(`/auth/${viewer.role}/continue`);
    }
    if (!viewer.role) {
      await marketplace.setRole(viewer.id, account);
    }
    redirect(`/auth/${account}/continue`);
  }

  if (clerkConfigured) {
    const { auth } = await import("@clerk/nextjs/server");
    const { userId } = await auth();
    if (userId) {
      return <AccountDeleted />;
    }
  }

  const title = account === "employer" ? "Register as an employer" : "Create your candidate account";
  const lead =
    account === "employer"
      ? "Continue to create or open an employer account. A subscription is not required to look through public profiles."
      : "Continue to create or open a candidate account. You will add your professional profile next.";

  return (
    <div className={`${shell.page} ${styles.authPage}`}>
      <div className={styles.intro}>
        <p className={styles.eyebrow}>TALENT LINK / {account === "employer" ? "EMPLOYERS" : "CANDIDATES"}</p>
        <h1 className={shell.title}>{title}</h1>
        <p className={shell.lead}>{lead}</p>
        <ul className={styles.benefits}>
          <li><span>01</span><div><strong>Trusted connections</strong><small>Meet verified professionals and employers.</small></div></li>
          <li><span>02</span><div><strong>Built for Kenya</strong><small>Discover opportunities across all 47 counties.</small></div></li>
          <li><span>03</span><div><strong>One profile, more possibilities</strong><small>Showcase your skills and move forward.</small></div></li>
        </ul>
      </div>
      <div className={styles.formPanel}>
      {clerkConfigured ? (
        <div className={styles.clerk}>
          <SignIn
            routing="hash"
            withSignUp
            forceRedirectUrl={`/auth/${account}/continue`}
            fallbackRedirectUrl={`/auth/${account}/continue`}
            signUpForceRedirectUrl={`/auth/${account}/continue`}
            signUpFallbackRedirectUrl={`/auth/${account}/continue`}
            transferable
          />
        </div>
      ) : (
        <div className={styles.fallback}>
          <SignInForm account={account} showDemo={!clerkConfigured} />
          <RegisterForm role={account} />
        </div>
      )}
      </div>
    </div>
  );
}
