import { notFound, redirect } from "next/navigation";
import Image from "next/image";
import { CandidateOnboarding } from "@/components/CandidateOnboarding";
import { EmployerOnboarding } from "@/components/EmployerOnboarding";
import { AccountDeleted } from "@/components/AccountDeleted";
import shell from "@/components/shell.module.css";
import styles from "./continue.module.css";
import { dashboardPath, isAccount } from "@/lib/marketplace/accounts";
import { clerkConfigured } from "@/lib/config";
import { getOptionalViewer } from "@/lib/marketplace/queries";
import { marketplace } from "@/lib/marketplace/store";
import { syncRoleMetadataBestEffort } from "@/lib/server/clerk";
import { log } from "@/lib/server/logger";

export default async function AuthContinuePage({ params }: { params: Promise<{ account: string }> }) {
  const account = (await params).account;
  if (!isAccount(account)) {
    notFound();
  }
  const viewer = await getOptionalViewer();
  if (!viewer) {
    if (clerkConfigured) {
      const { auth } = await import("@clerk/nextjs/server");
      const { userId } = await auth();
      if (userId) {
        return <AccountDeleted />;
      }
    }
    redirect(`/auth/${account}`);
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
  if (clerkConfigured) {
    try {
      const { auth } = await import("@clerk/nextjs/server");
      const { userId } = await auth();
      if (userId) await syncRoleMetadataBestEffort(userId, account);
    } catch (err) {
      log.warn("role.metadata.sync_failed", { role: account, err: String(err) });
    }
  }
  if (viewer.memberships.includes(account)) {
    await marketplace.resolveAccount(viewer.id, account);
    redirect(dashboardPath(account));
  }

  let email = viewer.email;
  let name = viewer.name;
  if (clerkConfigured) {
    const { currentUser } = await import("@clerk/nextjs/server");
    const clerkUser = await currentUser();
    email = clerkUser?.primaryEmailAddress?.emailAddress ?? email;
    name = clerkUser?.fullName || clerkUser?.firstName || name;
  }

  return (
    <div className={styles.page}>
      <section className={styles.visual} aria-label="Talent Link community">
        <Image
          src="/images/kenyan-professional-team.png"
          alt="A Kenyan professional welcoming candidates into a modern workplace"
          fill
          priority
          sizes="(max-width: 767px) 100vw, 42vw"
          className={styles.photo}
        />
        <div className={styles.visualCopy}>
          <p className={styles.eyebrow}>YOUR NEXT CHAPTER STARTS HERE</p>
          <h2>{account === "employer" ? "Meet the people who move your business forward." : "Make your experience impossible to overlook."}</h2>
          <p>Build a trusted profile and find the right opportunity across Kenya.</p>
        </div>
      </section>
      <section className={styles.formPanel}>
        <div className={styles.intro}>
          <p className={styles.formEyebrow}>{account === "employer" ? "EMPLOYER SETUP" : "CANDIDATE SETUP"}</p>
          <h1 className={shell.title}>{account === "employer" ? "Set up your organization" : "Create your professional profile"}</h1>
          <p className={shell.lead}>
            {account === "employer"
              ? "This creates your employer account. It does not start a subscription."
              : "Your phone, email, and resume stay private while you build your profile."}
          </p>
        </div>
        {account === "candidate" ? (
          <CandidateOnboarding name={name} email={email} draft={await marketplace.candidateDraft(viewer.id)} />
        ) : (
          <EmployerOnboarding organization="" county="" about="" details={null} />
        )}
      </section>
    </div>
  );
}
