import { notFound, redirect } from "next/navigation";
import Image from "next/image";
import { CandidateOnboarding } from "@/components/CandidateOnboarding";
import { EmployerOnboarding } from "@/components/EmployerOnboarding";
import { AccountDeleted } from "@/components/AccountDeleted";
import shell from "@/components/shell.module.css";
import styles from "./continue.module.css";
import { dashboardPath, isAccount } from "@/lib/marketplace/accounts";
import { clerkConfigured } from "@/lib/config";
import { getOptionalViewer, getSupabaseUserId } from "@/lib/marketplace/queries";
import { marketplace } from "@/lib/marketplace/store";
import { candidatesService } from "@/lib/server/services/candidates.service";
import { syncRoleMetadataBestEffort } from "@/lib/server/clerk";
import { usersRepository } from "@/lib/server/repositories/users.repository";
import { userRolesRepository } from "@/lib/server/repositories/user-roles.repository";
import { log } from "@/lib/server/logger";
import type { CandidateDetails } from "@/lib/marketplace/types";

export const dynamic = "force-dynamic";

export default async function AuthContinuePage({ params }: { params: Promise<{ account: string }> }) {
  const account = (await params).account;
  if (!isAccount(account)) {
    notFound();
  }
  // Set role in Clerk metadata and DB BEFORE reading viewer, so getOptionalViewer
  // sees the correct role instead of stale/null state from the first-request race.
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
          log.warn("continue.role.db_upsert_failed", {
            account,
            err: err instanceof Error ? err.message : String(err),
          });
        }
      }
    } catch (err) {
      log.warn("continue.role.metadata_sync_failed", {
        account,
        err: err instanceof Error ? err.message : String(err),
      });
    }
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
  if (viewer.role && viewer.role !== account && viewer.memberships.includes(viewer.role)) {
    redirect(dashboardPath(viewer.role));
  }
  if (viewer.role !== account) {
    await marketplace.setRole(viewer.id, account);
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

  let candidateProfileId: string | null = null;
  let candidateDraft: CandidateDetails | null = null;
  if (account === "candidate") {
    const supabaseUserId = await getSupabaseUserId();
    if (supabaseUserId) {
      const [draftProfile, mergedDraft] = await Promise.all([
        candidatesService.ensureDraftProfile(supabaseUserId, { name, email }),
        candidatesService.loadMergedDraft(supabaseUserId),
      ]);
      candidateProfileId = draftProfile.id;
      candidateDraft = mergedDraft;
    }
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
          <CandidateOnboarding
            name={name}
            email={email}
            profileId={candidateProfileId}
            draft={candidateDraft}
          />
        ) : (
          <EmployerOnboarding organization="" county="" about="" details={null} />
        )}
      </section>
    </div>
  );
}
