import { memo } from "react";
import Link from "next/link";
import { MapPin, Briefcase, Clock, Heart } from "lucide-react";
import type { TalentCardData } from "@/lib/marketplace/types";
import { setCandidateSaved } from "@/lib/marketplace/actions";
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

function CandidateCardBase({
  person,
  verificationStatus = "unverified",
  premiumCategory = "none",
  canSave = false,
  saved = false,
  returnTo = "/hire",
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
        {canSave ? (
          <form action={setCandidateSaved} className={styles.saveForm}>
            <input type="hidden" name="candidateId" value={person.id} />
            <input type="hidden" name="saved" value={String(!saved)} />
            <input type="hidden" name="returnTo" value={returnTo} />
            <button
              type="submit"
              className={`${styles.saveButton} ${saved ? styles.saved : ""}`}
              aria-label={`${saved ? "Remove saved" : "Save"} ${person.name}`}
              aria-pressed={saved}
            >
              <Heart size={16} aria-hidden="true" fill={saved ? "currentColor" : "none"} />
            </button>
          </form>
        ) : null}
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
export const CandidateCard = memo(CandidateCardBase);