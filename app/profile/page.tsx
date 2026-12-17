import { redirect } from "next/navigation";
import { getViewer, getSupabaseUserId } from "@/lib/marketplace/queries";
import { candidateProfilesRepository } from "@/lib/server/repositories/candidate-profiles.repository";
import { employerProfilesRepository } from "@/lib/server/repositories/employer-profiles.repository";
import { CandidateProfileManagement } from "@/components/profile/CandidateProfileManagement";
import { EmployerProfileManagement } from "@/components/profile/EmployerProfileManagement";
import { ProfileModalWrapper } from "@/components/profile/ProfileModalWrapper";
import { CandidateEditPanel } from "@/components/profile/panels/CandidateEditPanel";
import { CandidateJobsPanel } from "@/components/profile/panels/CandidateJobsPanel";
import { CandidateMessagesPanel } from "@/components/profile/panels/CandidateMessagesPanel";
import { CandidateDocumentsPanel } from "@/components/profile/panels/CandidateDocumentsPanel";
import { CandidateVerificationPanel } from "@/components/profile/panels/CandidateVerificationPanel";
import { CandidateNotificationsPanel } from "@/components/profile/panels/CandidateNotificationsPanel";
import { CandidateSettingsPanel } from "@/components/profile/panels/CandidateSettingsPanel";
import { EmployerSearchPanel } from "@/components/profile/panels/EmployerSearchPanel";
import { EmployerJobsPanel } from "@/components/profile/panels/EmployerJobsPanel";
import { EmployerSavedPanel } from "@/components/profile/panels/EmployerSavedPanel";
import { EmployerMessagesPanel } from "@/components/profile/panels/EmployerMessagesPanel";
import { EmployerPaymentsPanel } from "@/components/profile/panels/EmployerPaymentsPanel";
import { EmployerNotificationsPanel } from "@/components/profile/panels/EmployerNotificationsPanel";
import { EmployerSettingsPanel } from "@/components/profile/panels/EmployerSettingsPanel";
import { one } from "@/lib/marketplace/params";
import shell from "@/components/shell.module.css";

export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const result = await getViewer();

  if (result.kind === "unauthenticated") {
    redirect("/sign-in");
  }

  if (result.kind === "infrastructure_error") {
    return (
      <div className={shell.page}>
        <h1 className={shell.title}>Something went wrong</h1>
        <p className={shell.lead}>
          We could not load your profile right now. Please try again in a moment.
        </p>
      </div>
    );
  }

  const { viewer } = result;

  if (viewer.isAdmin) {
    redirect("/admin");
  }

  if (viewer.role === null) {
    redirect("/get-started");
  }

  if (viewer.role === "employer") {
    const supabaseUserId = await getSupabaseUserId();
    if (supabaseUserId) {
      const profile = await employerProfilesRepository.findByUserId(supabaseUserId);
      if (!profile || profile.organization.trim().length < 2) {
        redirect("/get-started/employer");
      }
    }
  }

  if (viewer.role === "candidate") {
    const supabaseUserId = await getSupabaseUserId();
    if (supabaseUserId) {
      const profile = await candidateProfilesRepository.findByUserId(supabaseUserId);
      if (!profile || !profile.headline) {
        redirect("/get-started/candidate");
      }
    }
  }

  const params = await searchParams;
  const modal = one(params.modal);

  if (viewer.role === "candidate") {
    return (
      <>
        <CandidateProfileManagement viewer={viewer} searchParams={searchParams} />
        {modal === "edit" ? (
          <ProfileModalWrapper title="Edit Profile" size="xl">
            <CandidateEditPanel viewer={viewer} searchParams={searchParams} />
          </ProfileModalWrapper>
        ) : null}
        {modal === "jobs" ? (
          <ProfileModalWrapper title="Browse Jobs" size="xl">
            <CandidateJobsPanel viewer={viewer} searchParams={searchParams} />
          </ProfileModalWrapper>
        ) : null}
        {modal === "messages" ? (
          <ProfileModalWrapper title="Messages">
            <CandidateMessagesPanel />
          </ProfileModalWrapper>
        ) : null}
        {modal === "documents" ? (
          <ProfileModalWrapper title="CV & Documents">
            <CandidateDocumentsPanel viewer={viewer} />
          </ProfileModalWrapper>
        ) : null}
        {modal === "verification" ? (
          <ProfileModalWrapper title="Verification">
            <CandidateVerificationPanel viewer={viewer} />
          </ProfileModalWrapper>
        ) : null}
        {modal === "notifications" ? (
          <ProfileModalWrapper title="Notifications">
            <CandidateNotificationsPanel viewer={viewer} />
          </ProfileModalWrapper>
        ) : null}
        {modal === "settings" ? (
          <ProfileModalWrapper title="Settings">
            <CandidateSettingsPanel viewer={viewer} />
          </ProfileModalWrapper>
        ) : null}
      </>
    );
  }

  return (
    <>
      <EmployerProfileManagement viewer={viewer} searchParams={searchParams} />
      {modal === "search" ? (
        <ProfileModalWrapper title="Find Talent" size="xl">
          <EmployerSearchPanel viewer={viewer} searchParams={searchParams} />
        </ProfileModalWrapper>
      ) : null}
      {modal === "jobs" ? (
        <ProfileModalWrapper title="Job Listings">
          <EmployerJobsPanel viewer={viewer} />
        </ProfileModalWrapper>
      ) : null}
      {modal === "saved" ? (
        <ProfileModalWrapper title="Saved Candidates" size="xl">
          <EmployerSavedPanel viewer={viewer} searchParams={searchParams} />
        </ProfileModalWrapper>
      ) : null}
      {modal === "messages" ? (
        <ProfileModalWrapper title="Messages">
          <EmployerMessagesPanel searchParams={searchParams} />
        </ProfileModalWrapper>
      ) : null}
      {modal === "payments" ? (
        <ProfileModalWrapper title="Payment History">
          <EmployerPaymentsPanel viewer={viewer} />
        </ProfileModalWrapper>
      ) : null}
      {modal === "notifications" ? (
        <ProfileModalWrapper title="Notifications">
          <EmployerNotificationsPanel viewer={viewer} />
        </ProfileModalWrapper>
      ) : null}
      {modal === "settings" ? (
        <ProfileModalWrapper title="Settings">
          <EmployerSettingsPanel viewer={viewer} />
        </ProfileModalWrapper>
      ) : null}
    </>
  );
}