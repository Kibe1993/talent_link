import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Lock, Bookmark, BookmarkCheck, Phone, Mail, FileText, ArrowLeft, ShieldCheck } from "lucide-react";
import shell from "@/components/shell.module.css";
import styles from "./page.module.css";
import { requireEmployer, accessRedirect } from "@/lib/marketplace/accounts";
import { categoryTitle } from "@/lib/marketplace/catalog";
import { one } from "@/lib/marketplace/params";
import { getOptionalViewer, talentProfile, getEmployerAvatarUrl } from "@/lib/marketplace/queries";
import { marketplace } from "@/lib/marketplace/store";
import { setCandidateSaved, recordProfileView, unlockCandidate } from "@/lib/marketplace/actions";
import { Portrait } from "@/components/Portrait";
import { Card } from "@/components/ui/card";
import { VerificationBadge } from "@/components/ui/verification-badge";
import { PremiumChip } from "@/components/ui/premium-chip";
import { Button } from "@/components/ui/button";
import { DashboardLayout } from "@/components/shared/dashboard/DashboardLayout";
import { EMPLOYER_NAV_GROUPS, type DashboardUser } from "@/lib/dashboard-nav";

export const dynamic = "force-dynamic";

export default async function EmployerCandidatePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const viewer = await getOptionalViewer();
  const access = requireEmployer(viewer);
  if (!access.ok) {
    redirect(accessRedirect("employer", access.reason));
  }

  const { id } = await params;
  const query = await searchParams;
  const person = await talentProfile(id, viewer);
  if (!person) {
    notFound();
  }

  const savedIds = new Set(await marketplace.savedCandidateIdsFor(viewer!.id));
  const isSaved = savedIds.has(id);
  const profile = await marketplace.profile(id);

  await recordProfileView(id);

  const avatarUrl = await getEmployerAvatarUrl(viewer!.id);
  const dashboardUser: DashboardUser = { name: viewer!.name, role: "employer", avatarUrl: avatarUrl ?? undefined };
  return (
    <DashboardLayout nav={EMPLOYER_NAV_GROUPS} user={dashboardUser}>
      <div className={shell.page}>
      <Link href="/employer/search" className={styles.backLink}>
        <ArrowLeft size={16} aria-hidden="true" />
        Back to search
      </Link>

      {one(query.saved) === "1" ? <p role="status" className={shell.status}>Candidate saved to your list.</p> : null}
      {one(query.saved) === "0" ? <p role="status" className={shell.status}>Candidate removed from your list.</p> : null}
      {one(query.unlocked) === "1" ? <p role="status" className={shell.status}>Contact details unlocked.</p> : null}
      {one(query.unlockError) === "limit_reached" ? <p role="alert" className={shell.note}>Unlock limit reached. Upgrade your access package for more unlocks.</p> : null}
      {one(query.unlockError) === "no_entitlement" ? <p role="alert" className={shell.note}>No active access package. Choose a package to unlock contacts.</p> : null}
      {one(query.unlockError) === "server" ? <p role="alert" className={shell.note}>Could not unlock contact. Please try again.</p> : null}

      <div className={styles.layout}>
        <div className={styles.main}>
          <Card className={styles.profileCard}>
            <div className={styles.identity}>
              <Portrait name={person.name} photoUrl={person.photoUrl} alt={`${person.name} photo`} size="profile" />
              <div className={styles.identityInfo}>
                <h1 className={styles.name}>{person.name}</h1>
                <p className={styles.headline}>{person.headline}</p>
                <p className={styles.meta}>
                  {categoryTitle(person.category)} · {person.field}
                </p>
                <p className={styles.meta}>
                  {person.qualification} · {person.county} · {person.years} {person.years === 1 ? "year" : "years"}
                </p>
                <div className={styles.badgeRow}>
                  <VerificationBadge status={profile?.verificationStatus ?? "unverified"} />
                  <PremiumChip category={profile?.premiumCategory ?? "none"} />
                  <span className={styles.ratePill}>{person.rateLabel}</span>
                </div>
              </div>
            </div>
          </Card>

          <Card className={styles.aboutCard}>
            <h2 className={styles.sectionTitle}>Background</h2>
            {person.bio ? <p className={styles.bio}>{person.bio}</p> : <p className={styles.noBio}>No background information provided.</p>}
          </Card>

          {person.skills.length > 0 ? (
            <Card className={styles.skillsCard}>
              <h2 className={styles.sectionTitle}>Skills</h2>
              <div className={styles.skills}>
                {person.skills.map((skill) => (
                  <span key={skill} className={styles.skill}>{skill}</span>
                ))}
              </div>
            </Card>
          ) : null}
        </div>

        <aside className={styles.side}>
          <Card className={styles.contactCard}>
            {person.locked ? (
              <div className={styles.lockedSection}>
                <div className={styles.lockedHeader}>
                  <Lock size={20} aria-hidden="true" />
                  <h2 className={styles.sectionTitle}>Contact details locked</h2>
                </div>
                <p className={styles.lockedBody}>
                  Unlock this candidate&apos;s phone number, email, and CV to get in touch directly.
                </p>
                <p className={styles.noRecurring}>
                  One-time payment. No automatic recurring fees.
                </p>
                {viewer!.subscribed ? (
                  <form action={unlockCandidate}>
                    <input type="hidden" name="candidateId" value={id} />
                    <input type="hidden" name="returnTo" value={`/employer/candidates/${id}`} />
                    <Button type="submit" fullWidth>
                      Unlock contact
                    </Button>
                  </form>
                ) : (
                  <Link href="/employer/pricing" className={styles.pricingLink}>
                    Get access package
                  </Link>
                )}
              </div>
            ) : (
              <div className={styles.unlockedSection}>
                <h2 className={styles.sectionTitle}>Contact details</h2>
                {person.phone ? (
                  <a href={`tel:${person.phone}`} className={styles.contactLink}>
                    <Phone size={16} aria-hidden="true" />
                    {person.phone}
                  </a>
                ) : null}
                {person.email ? (
                  <a href={`mailto:${person.email}`} className={styles.contactLink}>
                    <Mail size={16} aria-hidden="true" />
                    {person.email}
                  </a>
                ) : null}
                {person.resumeUrl ? (
                  <a href={person.resumeUrl} className={styles.contactLink}>
                    <FileText size={16} aria-hidden="true" />
                    Download CV
                  </a>
                ) : (
                  <p className={styles.noResume}>No CV on file.</p>
                )}
              </div>
            )}
          </Card>

          <Card className={styles.saveCard}>
            <form action={setCandidateSaved}>
              <input type="hidden" name="candidateId" value={id} />
              <input type="hidden" name="saved" value={isSaved ? "false" : "true"} />
              <input type="hidden" name="returnTo" value={`/employer/candidates/${id}`} />
              <Button
                type="submit"
                variant={isSaved ? "secondary" : "primary"}
                fullWidth
              >
                {isSaved ? <><BookmarkCheck size={16} aria-hidden="true" /> Saved</> : <><Bookmark size={16} aria-hidden="true" /> Save candidate</>}
              </Button>
            </form>
            <p className={styles.saveNote}>Saving is free and helps you track candidates of interest.</p>
          </Card>

          <Card className={styles.privacyCard}>
            <div className={styles.privacyHeader}>
              <ShieldCheck size={16} aria-hidden="true" />
              <p className={styles.privacyText}>
                Candidate contact information is protected. National ID documents are never shared with employers.
              </p>
            </div>
          </Card>
        </aside>
      </div>
      </div>
    </DashboardLayout>
  );
}