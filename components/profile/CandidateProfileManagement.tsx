import Link from "next/link";
import { User, FileText, Briefcase, Mail, Eye, Bell, Settings, SlidersHorizontal } from "lucide-react";
import shell from "@/components/shell.module.css";
import { candidateDashboardAggregate, getCandidateAvatarUrl, getSupabaseUserId, getOptionalViewer } from "@/lib/marketplace/queries";
import { VerificationBadge } from "@/components/ui/verification-badge";
import { PremiumChip } from "@/components/ui/premium-chip";
import { RegistrationFeePrompt } from "@/components/registration-fee-prompt";
import { candidateProfilesRepository } from "@/lib/server/repositories/candidate-profiles.repository";
import { registrationPaymentsService } from "@/lib/server/services/registration-payments.service";
import { CandidateAvatar } from "@/components/ui/candidate-avatar";
import type { VerificationStatus, PremiumCategory } from "@/lib/marketplace/types";
import { one } from "@/lib/marketplace/params";

type CandidateViewer = NonNullable<Awaited<ReturnType<typeof getOptionalViewer>>>;

export async function CandidateProfileManagement({
  viewer,
  searchParams,
}: {
  viewer: CandidateViewer;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const aggregate = await candidateDashboardAggregate(viewer);

  const supabaseUserId = await getSupabaseUserId();
  const supabaseProfile = supabaseUserId ? await candidateProfilesRepository.findByUserId(supabaseUserId) : null;

  const verificationStatus: VerificationStatus = (supabaseProfile?.verification_status as VerificationStatus) ?? "unverified";
  const premiumCategory: PremiumCategory = (supabaseProfile?.premium_category as PremiumCategory) ?? "none";
  const profileStatus = supabaseProfile?.profile_status ?? "draft";

  const avatarUrl = await getCandidateAvatarUrl();

  let hasPaidRegistrationFee = true;
  if (supabaseUserId && supabaseProfile) {
    hasPaidRegistrationFee = await registrationPaymentsService.hasPaidRegistrationFee(supabaseProfile.id);
  }
  const registrationFeeKes = Number(process.env.CANDIDATE_REGISTRATION_FEE_KES ?? "500");

  const completion = supabaseProfile
    ? Math.round(
        (
          [
            supabaseProfile.name,
            supabaseProfile.headline,
            supabaseProfile.bio,
            supabaseProfile.phone,
            supabaseProfile.field,
            supabaseProfile.qualification,
            supabaseProfile.availability,
            supabaseProfile.rate_label,
          ].filter((f) => f && f.trim().length > 0).length +
          (supabaseProfile.skills.length > 0 ? 1 : 0) +
          (supabaseProfile.years > 0 ? 1 : 0)
        ) / 10 * 100,
      )
    : 0;

  return (
    <div className={shell.page}>
      <h1 className={shell.title}>My Profile</h1>
      <p className={shell.lead}>Manage your professional profile and career activity.</p>

      {!hasPaidRegistrationFee ? (
        <RegistrationFeePrompt feeKes={registrationFeeKes} />
      ) : null}

      {one(params.applied) === "1" ? (
        <p role="status" className={shell.status}>Your application has been submitted.</p>
      ) : null}
      {one(params.published) === "1" ? (
        <p role="status" className={shell.status}>Your profile has been published.</p>
      ) : null}

      <div className={shell.panel}>
        <div style={{ display: "flex", alignItems: "center", gap: "1rem", marginBottom: "1rem" }}>
          <CandidateAvatar name={supabaseProfile?.name ?? viewer.name} photoUrl={avatarUrl} size={64} />
          <div>
            <h2 className={shell.title}>{supabaseProfile?.name ?? viewer.name}</h2>
            <p className={shell.lead}>{supabaseProfile?.headline || "No headline set"}</p>
          </div>
        </div>

        <dl style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.5rem", marginTop: "1rem" }}>
          <dt>Status</dt>
          <dd>{profileStatus}</dd>
          <dt>Verification</dt>
          <dd><VerificationBadge status={verificationStatus} /></dd>
          <dt>Premium</dt>
          <dd>{premiumCategory !== "none" ? <PremiumChip category={premiumCategory} /> : "—"}</dd>
          <dt>Completion</dt>
          <dd>{completion}%</dd>
        </dl>

        <Link href="/profile?modal=edit&edit=1" className={shell.textLink} style={{ display: "inline-block", marginTop: "1rem" }}>
          Edit Profile
        </Link>
      </div>

      <div className={shell.panel}>
        <h2 className={shell.title}>Manage</h2>
        <nav style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: "0.75rem", marginTop: "1rem" }}>
          <Link href="/profile?modal=edit&edit=1" className={shell.textLink}><User size={16} aria-hidden="true" /> Edit Profile</Link>
          <Link href="/profile?modal=jobs" className={shell.textLink}><Briefcase size={16} aria-hidden="true" /> Applications</Link>
          <Link href="/profile?modal=documents" className={shell.textLink}><FileText size={16} aria-hidden="true" /> Documents</Link>
          <Link href="/profile?modal=messages" className={shell.textLink}><Mail size={16} aria-hidden="true" /> Messages{aggregate.unreadMessages > 0 ? ` (${aggregate.unreadMessages} unread)` : ""}</Link>
          <Link href="/profile?modal=verification" className={shell.textLink}><SlidersHorizontal size={16} aria-hidden="true" /> Verification</Link>
          {supabaseProfile ? (
            <Link href={`/talent/${supabaseProfile.id}`} className={shell.textLink}><Eye size={16} aria-hidden="true" /> Public Profile</Link>
          ) : null}
          <Link href="/profile?modal=notifications" className={shell.textLink}><Bell size={16} aria-hidden="true" /> Notifications</Link>
          <Link href="/profile?modal=settings" className={shell.textLink}><Settings size={16} aria-hidden="true" /> Settings</Link>
        </nav>
      </div>
    </div>
  );
}