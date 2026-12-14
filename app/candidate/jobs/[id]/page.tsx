import { redirect } from "next/navigation";
import { Briefcase, MapPin, Clock, Award, Calendar, Building2, FileText } from "lucide-react";
import { DashboardLayout } from "@/components/shared/dashboard/DashboardLayout";
import { CANDIDATE_NAV_GROUPS, type DashboardUser } from "@/lib/dashboard-nav";
import { EmptyState } from "@/components/ui/empty-state";
import { JobApplicationForm } from "@/components/JobApplicationForm";
import { requireCandidateAsync, accessRedirect } from "@/lib/marketplace/accounts";
import { getOptionalViewer, listJobs, ownProfile, getCandidateAvatarUrl, getSupabaseUserId } from "@/lib/marketplace/queries";
import { marketplace } from "@/lib/marketplace/store";
import { candidateProfilesRepository } from "@/lib/server/repositories/candidate-profiles.repository";
import { registrationPaymentsService } from "@/lib/server/services/registration-payments.service";
import shell from "@/components/shell.module.css";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

const employmentLabels: Record<string, string> = {
  "full-time": "Full Time",
  "part-time": "Part Time",
  contract: "Contract",
  casual: "Casual",
  internship: "Internship",
  attachment: "Attachment",
};

export default async function JobDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await getOptionalViewer();
  const access = await requireCandidateAsync(viewer);
  if (!access.ok) redirect(accessRedirect("candidate", access.reason));

  const avatarUrl = await getCandidateAvatarUrl();
  const dashboardUser: DashboardUser = { name: viewer!.name, role: "candidate", avatarUrl: avatarUrl ?? undefined };
  const jobs = await listJobs();
  const job = jobs.find((j) => j.id === id);
  if (!job) {
    return (
      <DashboardLayout nav={CANDIDATE_NAV_GROUPS} user={dashboardUser}>
        <div className={shell.page}>
          <EmptyState title="Job not found" description="This opportunity may have been removed." action={{ label: "Browse jobs", href: "/candidate/jobs" }} />
        </div>
      </DashboardLayout>
    );
  }

  const hasApplied = await marketplace.applicationJobIdsFor(viewer!.id).then((ids) => ids.includes(job.id));
  const employerProfile = await marketplace.employerProfile(job.employerId);
  const profile = await ownProfile(viewer!);
  const candidateProfile = profile
    ? {
        name: profile.name,
        email: profile.email,
        phone: profile.phone,
        county: profile.county,
        headline: profile.headline,
        bio: profile.bio,
        skills: profile.skills,
      }
    : null;

  const supabaseUserId = await getSupabaseUserId();
  let hasResumeOnFile = false;
  let prefilledCvContent: string | null = null;
  let hasPaidRegistrationFee = false;
  if (supabaseUserId) {
    const candidateProfileRow = await candidateProfilesRepository.findByUserId(supabaseUserId);
    if (candidateProfileRow) {
      const primaryResume = await candidateProfilesRepository.findPrimaryResume(candidateProfileRow.id);
      hasResumeOnFile = !!primaryResume;
      if (primaryResume?.cloudinary_url) {
        prefilledCvContent = primaryResume.cloudinary_url;
      } else if (primaryResume?.original_filename) {
        prefilledCvContent = primaryResume.original_filename;
      }
      hasPaidRegistrationFee = await registrationPaymentsService.hasPaidRegistrationFee(candidateProfileRow.id);
    }
  }
  const deadline = job.applicationDeadline
    ? new Date(job.applicationDeadline + "T23:59:59Z").toLocaleDateString("en-KE", { day: "numeric", month: "long", year: "numeric" })
    : null;

  return (
    <DashboardLayout nav={CANDIDATE_NAV_GROUPS} user={dashboardUser}>
      <div className={shell.page}>
        <div className={styles.layout}>
          <div className={styles.main}>
            <div className={styles.header}>
              <span className={styles.categoryBadge}>{job.category}</span>
              <h1 className={styles.title}>{job.title}</h1>
              <div className={styles.employerRow}>
                <Building2 size={18} aria-hidden="true" />
                <span className={styles.employerName}>{job.employerName}</span>
                <span className={styles.dot}>·</span>
                <span>{job.field}</span>
              </div>
            </div>

            <section className={styles.section}>
              <h2 className={styles.sectionTitle}>Job description</h2>
              <p className={styles.description}>{job.description}</p>
            </section>

            {job.skills.length > 0 ? (
              <section className={styles.section}>
                <h2 className={styles.sectionTitle}>Required skills</h2>
                <div className={styles.skills}>
                  {job.skills.map((skill) => <span key={skill} className={styles.skill}>{skill}</span>)}
                </div>
              </section>
            ) : null}

            {employerProfile ? (
              <section className={styles.section}>
                <h2 className={styles.sectionTitle}>About the employer</h2>
                <div className={styles.employerCard}>
                  <h3>{employerProfile.organization}</h3>
                  <p className={styles.employerAbout}>{employerProfile.about}</p>
                  <div className={styles.employerMeta}>
                    <span><MapPin size={14} aria-hidden="true" /> {employerProfile.county}</span>
                    {employerProfile.details?.industry ? <span><Briefcase size={14} aria-hidden="true" /> {employerProfile.details.industry}</span> : null}
                  </div>
                </div>
              </section>
            ) : null}

            <section className={styles.applySection}>
              <h2 className={styles.sectionTitle}>Apply for this opportunity</h2>
              {hasApplied ? (
                <div className={styles.appliedNotice}>
                  <FileText size={20} aria-hidden="true" />
                  <p>You have already applied for this position. The employer will review your application and respond.</p>
                </div>
              ) : hasPaidRegistrationFee ? (
                <div className={styles.applyForm}>
                  <p className={styles.applyNote}>Send a message to {job.employerName} with your application. Your profile will be shared automatically.</p>
                  <JobApplicationForm
                    jobId={job.id}
                    jobTitle={job.title}
                    employerName={job.employerName}
                    jobSkills={job.skills}
                    jobQualification={job.qualification}
                    jobExperienceMinYears={job.experienceMinYears}
                    candidateProfile={candidateProfile}
                    hasResumeOnFile={hasResumeOnFile}
                    prefilledCvContent={prefilledCvContent}
                  />
                </div>
              ) : (
                <div className={styles.paywall}>
                  <div className={styles.paywallIcon}><Award size={28} aria-hidden="true" /></div>
                  <h3>Pay the registration fee to apply</h3>
                  <p>Candidates pay a one-time registration fee to apply for jobs. Visit your dashboard to complete the payment.</p>
                  <a className={styles.paywallCta} href="/candidate/dashboard">Go to dashboard</a>
                </div>
              )}
            </section>
          </div>

          <aside className={styles.sidebar}>
            <div className={styles.sidebarCard}>
              <h3 className={styles.sidebarTitle}>Job details</h3>
              <dl className={styles.detailList}>
                <div className={styles.detailRow}>
                  <dt><Clock size={14} aria-hidden="true" /> Employment type</dt>
                  <dd>{employmentLabels[job.employmentType] ?? job.employmentType}</dd>
                </div>
                <div className={styles.detailRow}>
                  <dt><MapPin size={14} aria-hidden="true" /> Location</dt>
                  <dd>{job.county}</dd>
                </div>
                <div className={styles.detailRow}>
                  <dt><Award size={14} aria-hidden="true" /> Experience</dt>
                  <dd>{job.experienceMinYears}+ years</dd>
                </div>
                <div className={styles.detailRow}>
                  <dt><FileText size={14} aria-hidden="true" /> Qualification</dt>
                  <dd>{job.qualification}</dd>
                </div>
                <div className={styles.detailRow}>
                  <dt><Calendar size={14} aria-hidden="true" /> Deadline</dt>
                  <dd>{deadline ?? "Open until filled"}</dd>
                </div>
                <div className={styles.detailRow}>
                  <dt><Briefcase size={14} aria-hidden="true" /> Category</dt>
                  <dd>{job.category}</dd>
                </div>
              </dl>
            </div>
          </aside>
        </div>
      </div>
    </DashboardLayout>
  );
}