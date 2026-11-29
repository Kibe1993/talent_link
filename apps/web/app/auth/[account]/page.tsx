import { SignIn } from "@clerk/nextjs";
import { notFound, redirect } from "next/navigation";
import { RegisterForm } from "@/components/RegisterForm";
import { SignInForm } from "@/components/SignInForm";
import shell from "@/components/shell.module.css";
import { isAccount } from "@/lib/marketplace/accounts";
import { clerkConfigured } from "@/lib/config";
import { getViewer } from "@/lib/marketplace/queries";
import styles from "./auth.module.css";

export default async function AuthAccountPage({ params }: { params: Promise<{ account: string }> }) {
  const account = (await params).account;
  if (!isAccount(account)) {
    notFound();
  }
  const viewer = await getViewer();
  if (viewer) {
    redirect(`/auth/${account}/continue`);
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
      </div>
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
  );
}
