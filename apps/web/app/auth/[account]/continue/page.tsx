import { notFound, redirect } from "next/navigation";
import { CandidateOnboarding } from "@/components/CandidateOnboarding";
import { EmployerOnboarding } from "@/components/EmployerOnboarding";
import shell from "@/components/shell.module.css";
import { dashboardPath, isAccount } from "@/lib/marketplace/accounts";
import { clerkConfigured } from "@/lib/config";
import { getViewer } from "@/lib/marketplace/queries";
import { marketplace } from "@/lib/marketplace/store";

export default async function AuthContinuePage({ params }: { params: Promise<{ account: string }> }) {
  const account = (await params).account;
  if (!isAccount(account)) {
    notFound();
  }
  const viewer = await getViewer();
  if (!viewer) {
    redirect(`/auth/${account}`);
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
    <div className={shell.page}>
      <h1 className={shell.title}>{account === "employer" ? "Set up your organization" : "Set up your profile"}</h1>
      <p className={shell.lead}>
        {account === "employer"
          ? "This creates your employer account. It does not start a subscription."
          : "This creates your candidate account. Your phone, email, and resume stay private."}
      </p>
      {account === "candidate" ? (
        <CandidateOnboarding name={name} email={email} draft={await marketplace.candidateDraft(viewer.id)} />
      ) : (
        <EmployerOnboarding organization="" county="" about="" details={null} />
      )}
    </div>
  );
}
