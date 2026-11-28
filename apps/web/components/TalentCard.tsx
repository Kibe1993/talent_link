import Link from "next/link";
import { t } from "@/lib/messages";
import type { TalentCardData } from "@/lib/marketplace/types";
import { setCandidateSaved } from "@/lib/marketplace/actions";
import { Portrait } from "./Portrait";
import styles from "./TalentCard.module.css";

export function TalentCard({ person, canSave = false, saved = false, returnTo = "/hire" }: { person: TalentCardData; canSave?: boolean; saved?: boolean; returnTo?: string }) {
  return (
    <article className={styles.card}>
      <div className={styles.top}>
        <Portrait name={person.name} photoUrl={person.photoUrl} alt="" />
        <div>
          <h2 className={styles.name}>{person.name}</h2>
          <p className={styles.meta}>
            {person.field} · {person.qualification}
          </p>
          <p className={styles.meta}>{person.county}</p>
          <p className={styles.meta}>{person.availability.replaceAll("-", " ")}</p>
        </div>
      </div>
      <p className={styles.headline}>{person.headline}</p>
      <div className={styles.footer}>
        <span className={styles.meta}>
          {person.years} {person.years === 1 ? t("hire.year") : t("hire.years")}
        </span>
        <span className={styles.pill}>{person.rateLabel}</span>
      </div>
      <div className={styles.actions}>
        <Link className={styles.view} href={`/talent/${person.id}`}>View profile</Link>
        {canSave ? (
          <form action={setCandidateSaved}>
            <input type="hidden" name="candidateId" value={person.id} />
            <input type="hidden" name="saved" value={String(!saved)} />
            <input type="hidden" name="returnTo" value={returnTo} />
            <button type="submit" aria-label={`${saved ? "Remove saved" : "Save"} ${person.name}`}>{saved ? "Saved ♥" : "Save ♡"}</button>
          </form>
        ) : null}
      </div>
    </article>
  );
}
