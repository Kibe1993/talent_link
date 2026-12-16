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
import { syncRoleMetadataBestEffort } from "@/lib/server/clerk";
import { usersRepository } from "@/lib/server/repositories/users.repository";
import { userRolesRepository } from "@/lib/server/repositories/user-roles.repository";
import { log } from "@/lib/server/logger";
import styles from "./auth.module.css";

export const dynamic = "force-dynamic";

export default async function AuthAccountPage({ params }: { params: Promise<{ account: string }> }) {
  const account = (await params).account;
  if (!isAccount(account)) {
    notFound();
  }
  // Set role metadata early so getOptionalViewer sees the correct role.
  if (clerkConfigured) {
    try {
      const { auth } = await import("@clerk/nextjs/server");
      const { userId } = await auth();
      if (userId) {
        await syncRoleMetadataBestEffort(userId, account);
        try {
          const supabaseUser = await usersRepository.findByClerkId(userId);
          if (supabaseUser && supabaseUser.status !== "deleted") {
            await userRolesRepository.insert(null, supabaseUser.id, account);
          }
        } catch (err) {
          log.warn("auth.role.db_upsert_failed", {
            account,
            err: err instanceof Error ? err.message : String(err),
          });
        }
      }
    } catch (err) {
      log.warn("auth.role.metadata_sync_failed", {
        account,
        err: err instanceof Error ? err.message : String(err),
      });
    }
  }

  const viewer = await getOptionalViewer();
  if (viewer) {
    if (viewer.memberships.includes(account)) {
      await marketplace.resolveAccount(viewer.id, account);
      redirect(dashboardPath(account));
    }
    if (viewer.role && viewer.role !== account && viewer.memberships.includes(viewer.role)) {
      redirect(dashboardPath(viewer.role));
    }
    if (viewer.role !== account) {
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
