import Link from "next/link";
import { AuthLink } from "@/components/AuthLink";
import { notFound } from "next/navigation";
import { Portrait } from "@/components/Portrait";
import shell from "@/components/shell.module.css";
import { categoryTitle } from "@/lib/marketplace/catalog";
import { one } from "@/lib/marketplace/params";
import { getViewer, talentProfile } from "@/lib/marketplace/queries";
import { t } from "@/lib/messages";
import styles from "../talent.module.css";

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
  const viewer = await getViewer();
  const person = await talentProfile(id, viewer);
  if (!person) {
    notFound();
  }

  return (
    <div className={shell.page}>
      <Link className={styles.back} href="/hire">
        {t("talent.back")}
      </Link>
      {one(query.saved) === "1" ? <p className={shell.status}>{t("talent.saved")}</p> : null}
      <div className={styles.layout}>
        <div className={styles.identity}>
          <Portrait name={person.name} photoUrl={person.photoUrl} alt={`${person.name} photo`} size="profile" />
          <h1>{person.name}</h1>
          <p className={styles.meta}>{person.headline}</p>
          <p className={styles.meta}>
            {categoryTitle(person.category)} · {person.field}
          </p>
          <p className={styles.meta}>
            {person.qualification} · {person.county} · {person.years} {person.years === 1 ? t("hire.year") : t("hire.years")}
          </p>
          <p>
            <span className={styles.pill}>{person.rateLabel}</span>
          </p>
          {person.skills.length > 0 ? (
            <div className={styles.skills}>
              {person.skills.map((skill) => (
                <span key={skill}>{skill}</span>
              ))}
            </div>
          ) : null}
        </div>
        <section className={styles.main}>
          <h2>{t("talent.background")}</h2>
          {person.bio ? <p>{person.bio}</p> : <p className={shell.note}>{t("talent.lockedBody")}</p>}
          {person.owned ? <p className={shell.note}>{t("talent.owned")}</p> : null}
        </section>
        <aside className={styles.side}>
          {person.locked ? (
            <div className={styles.locked}>
              <h2>{t("talent.lockedTitle")}</h2>
              <p>{t("talent.lockedBody")}</p>
              {person.hasResume ? <p>{t("talent.resumeOnFile")}</p> : <p>{t("talent.noResume")}</p>}
              {viewer?.role === "candidate" ? <p>{t("talent.candidateNote")}</p> : null}
              <div className={styles.actions}>
                {!viewer ? (
                  <AuthLink mode="sign-in" role="employer" href="/sign-in/employer" className={styles.primary}>
                    {t("talent.signIn")}
                  </AuthLink>
                ) : null}
                {viewer?.role === "employer" || !viewer ? (
                  <Link className={viewer ? styles.primary : styles.secondary} href="/packages">
                    {t("talent.subscribe")}
                  </Link>
                ) : null}
              </div>
            </div>
          ) : (
            <>
              <h2>{t("talent.contact")}</h2>
              {person.phone ? <a href={`tel:${person.phone}`}>{person.phone}</a> : null}
              {person.email ? <a href={`mailto:${person.email}`}>{person.email}</a> : null}
              <h2>{t("talent.resume")}</h2>
              {person.resumeUrl ? (
                <a href={person.resumeUrl}>{t("talent.download")}</a>
              ) : (
                <p className={shell.note}>{t("talent.noResume")}</p>
              )}
              {person.owned ? (
                <Link href="/get-hired">{t("talent.edit")}</Link>
              ) : null}
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
