import Link from "next/link";
import { t } from "@/lib/messages";
import type { TalentCardData } from "@/lib/marketplace/types";
import { Portrait } from "./Portrait";
import styles from "./TalentCard.module.css";

export function TalentCard({ person }: { person: TalentCardData }) {
  return (
    <Link className={styles.card} href={`/talent/${person.id}`}>
      <div className={styles.top}>
        <Portrait name={person.name} photoUrl={person.photoUrl} alt="" />
        <div>
          <h2 className={styles.name}>{person.name}</h2>
          <p className={styles.meta}>
            {person.field} · {person.qualification}
          </p>
          <p className={styles.meta}>{person.county}</p>
        </div>
      </div>
      <p className={styles.headline}>{person.headline}</p>
      <div className={styles.footer}>
        <span className={styles.meta}>
          {person.years} {person.years === 1 ? t("hire.year") : t("hire.years")}
        </span>
        <span className={styles.pill}>{person.rateLabel}</span>
      </div>
    </Link>
  );
}
