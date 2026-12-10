import Link from "next/link";
import { AuthLink } from "@/components/AuthLink";
import { notFound } from "next/navigation";
import { Lock, Phone, Mail, FileText, ArrowLeft, MapPin, Briefcase, Clock } from "lucide-react";
import { Portrait } from "@/components/Portrait";
import shell from "@/components/shell.module.css";
import styles from "../talent.module.css";
import { Card } from "@/components/ui/card";

import { VerificationBadge } from "@/components/ui/verification-badge";
import { PremiumChip } from "@/components/ui/premium-chip";
import { categoryTitle } from "@/lib/marketplace/catalog";
import { one } from "@/lib/marketplace/params";
import { getOptionalViewer, talentProfile } from "@/lib/marketplace/queries";
import { marketplace } from "@/lib/marketplace/store";
import { recordProfileView } from "@/lib/marketplace/actions";
import { t } from "@/lib/messages";

export const dynamic = "force-dynamic";

export default async function TalentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const viewer = await getOptionalViewer();
  const person = await talentProfile(id, viewer);
  if (!person) {
    notFound();
  }

  const profile = await marketplace.profile(id);

  if (viewer?.role === "employer") {
    await recordProfileView(id);
  }

  return (
    <div className={shell.page}>
      <Link className={styles.back} href="/hire">
        <ArrowLeft size={16} aria-hidden="true" />
        {t("talent.back")}
      </Link>

      {one(query.saved) === "1" ? <p className={shell.status}>{t("talent.saved")}</p> : null}

      <div className={styles.layout}>
        <div className={styles.mainCol}>
          <Card className={styles.profileCard}>
            <div className={styles.identity}>
              <Portrait name={person.name} photoUrl={person.photoUrl} alt={`${person.name} photo`} size="profile" />
              <div className={styles.identityInfo}>
                <h1 className={styles.name}>{person.name}</h1>
                <p className={styles.headline}>{person.headline}</p>
                <div className={styles.metaRow}>
                  <span className={styles.metaItem}><MapPin size={14} aria-hidden="true" /> {person.county}</span>
                  <span className={styles.metaItem}><Briefcase size={14} aria-hidden="true" /> {categoryTitle(person.category)}</span>
                  <span className={styles.metaItem}><Clock size={14} aria-hidden="true" /> {person.availability.replaceAll("-", " ")}</span>
                </div>
                <div className={styles.badgeRow}>
                  <VerificationBadge status={profile?.verificationStatus ?? "unverified"} />
                  <PremiumChip category={profile?.premiumCategory ?? "none"} />
                  <span className={styles.ratePill}>{person.rateLabel}</span>
                </div>
              </div>
            </div>
          </Card>

          <Card className={styles.aboutCard}>
            <h2 className={styles.sectionTitle}>{t("talent.background")}</h2>
            {person.bio ? <p className={styles.bio}>{person.bio}</p> : <p className={styles.noBio}>{t("talent.lockedBody")}</p>}
            {person.owned ? <p className={styles.ownedNote}>{t("talent.owned")}</p> : null}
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

          <Card className={styles.detailsCard}>
            <h2 className={styles.sectionTitle}>Profile details</h2>
            <dl className={styles.detailsList}>
              <div className={styles.detailRow}>
                <dt>Field</dt>
                <dd>{person.field}</dd>
              </div>
              <div className={styles.detailRow}>
                <dt>Qualification</dt>
                <dd>{person.qualification}</dd>
              </div>
              <div className={styles.detailRow}>
                <dt>Experience</dt>
                <dd>{person.years} {person.years === 1 ? "year" : "years"}</dd>
              </div>
              <div className={styles.detailRow}>
                <dt>County</dt>
                <dd>{person.county}</dd>
              </div>
            </dl>
          </Card>
        </div>

        <aside className={styles.sideCol}>
          <Card className={`${styles.contactCard} ${person.locked ? styles.lockedContact : styles.unlockedContact}`}>
            {person.locked ? (
              <div className={styles.lockedSection}>
                <div className={styles.lockedHeader}>
                  <Lock size={20} aria-hidden="true" />
                  <h2 className={styles.sectionTitle}>{t("talent.lockedTitle")}</h2>
                </div>
                <p className={styles.lockedBody}>{t("talent.lockedBody")}</p>
                {person.hasResume ? <p className={styles.resumeNote}>{t("talent.resumeOnFile")}</p> : <p className={styles.resumeNote}>{t("talent.noResume")}</p>}
                {viewer?.role === "candidate" ? <p className={styles.candidateNote}>{t("talent.candidateNote")}</p> : null}
                <p className={styles.noRecurring}>One-time payment. No automatic recurring fees.</p>
                <div className={styles.actions}>
                  {!viewer ? (
                    <AuthLink mode="sign-in" role="employer" href="/sign-in/employer" className={styles.signInLink}>
                      {t("talent.signIn")}
                    </AuthLink>
                  ) : null}
                  {viewer?.role === "employer" || !viewer ? (
                    <Link href="/pricing" className={styles.pricingLink}>
                      {t("talent.subscribe")}
                    </Link>
                  ) : null}
                </div>
              </div>
            ) : (
              <div className={styles.unlockedSection}>
                <h2 className={styles.sectionTitle}>{t("talent.contact")}</h2>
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
                <h2 className={styles.sectionTitle}>{t("talent.resume")}</h2>
                {person.resumeUrl ? (
                  <a href={person.resumeUrl} className={styles.contactLink}>
                    <FileText size={16} aria-hidden="true" />
                    {t("talent.download")}
                  </a>
                ) : (
                  <p className={styles.resumeNote}>{t("talent.noResume")}</p>
                )}
                {person.owned ? (
                  <Link href="/get-hired" className={styles.editLink}>
                    {t("talent.edit")}
                  </Link>
                ) : null}
              </div>
            )}
          </Card>
        </aside>
      </div>
    </div>
  );
}
