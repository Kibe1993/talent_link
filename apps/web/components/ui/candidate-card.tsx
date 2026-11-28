import Link from "next/link";
import { MapPin, Briefcase, Clock } from "lucide-react";
import type { TalentCardData } from "@/lib/marketplace/types";
import { Portrait } from "../Portrait";
import { VerificationBadge, type VerificationStatus } from "./verification-badge";
import { PremiumChip, type PremiumCategory } from "./premium-chip";
import styles from "./candidate-card.module.css";

export type CandidateCardProps = {
  person: TalentCardData;
  verificationStatus?: VerificationStatus;
  premiumCategory?: PremiumCategory;
  canSave?: boolean;
  saved?: boolean;
  returnTo?: string;
  href?: string;
};

export function CandidateCard({
  person,
  verificationStatus = "unverified",
  premiumCategory = "none",
  href,
}: CandidateCardProps) {
  return (
    <article className={styles.card}>
      <div className={styles.header}>
        <Portrait name={person.name} photoUrl={person.photoUrl} alt="" />
        <div className={styles.identity}>
          <h3 className={styles.name}>{person.name}</h3>
          <p className={styles.occupation}>{person.field}</p>
          <div className={styles.metaRow}>
            <span className={styles.metaItem}><MapPin size={14} aria-hidden="true" /> {person.county}</span>
            <span className={styles.metaItem}><Briefcase size={14} aria-hidden="true" /> {person.years} {person.years === 1 ? "year" : "years"}</span>
          </div>
        </div>
      </div>
      <p className={styles.headline}>{person.headline}</p>
      {person.skills.length > 0 ? (
        <div className={styles.skills}>
          {person.skills.slice(0, 5).map((skill) => (
            <span key={skill} className={styles.skill}>{skill}</span>
          ))}
        </div>
      ) : null}
      <div className={styles.badges}>
        <VerificationBadge status={verificationStatus} />
        <PremiumChip category={premiumCategory} />
        <span className={styles.availability}>
          <Clock size={14} aria-hidden="true" />
          {person.availability.replaceAll("-", " ")}
        </span>
      </div>
      <div className={styles.footer}>
        <span className={styles.rate}>{person.rateLabel}</span>
        <Link className={styles.viewLink} href={href ?? `/talent/${person.id}`}>View profile</Link>
      </div>
    </article>
  );
}