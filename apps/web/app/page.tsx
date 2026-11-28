import Image from "next/image";
import Link from "next/link";
import { AuthLink } from "@/components/AuthLink";
import { GraduationCap, House, Shield, Truck, UserRound, Users, Wrench, Zap } from "lucide-react";
import { categories, counties } from "@/lib/marketplace/catalog";
import { listTestimonies, searchTalent } from "@/lib/marketplace/queries";
import { t } from "@/lib/messages";
import { Stars } from "@/components/Stars";
import { CandidateCard } from "@/components/ui/candidate-card";
import { EmptyState } from "@/components/ui/empty-state";
import styles from "./page.module.css";

const icons = {
  artisans: Wrench,
  professionals: GraduationCap,
  informal: House,
  side: Truck,
} as const;

const reasons = [
  { icon: Shield, title: t("home.secureTitle"), body: t("home.secureBody") },
  { icon: Users, title: t("home.diverseTitle"), body: t("home.diverseBody") },
  { icon: Zap, title: t("home.instantTitle"), body: t("home.instantBody") },
];

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ testimony?: string }>;
}) {
  const params = await searchParams;
  const [testimonies, featured] = await Promise.all([listTestimonies(), searchTalent({})]);
  const featuredTalent = featured.slice(0, 3);

  return (
    <div>
      <section className={styles.hero}>
        <div className={styles.copy}>
          <h1 className={styles.title}>
            {t("home.heroTitle")} <span className={styles.accent}>{t("home.heroAccent")}</span>
          </h1>
          <p className={styles.lead}>{t("home.lead")}</p>
          <div className={styles.actions}>
            <Link className={styles.find} href="/hire">
              {t("home.findTalent")}
            </Link>
            <Link href="/jobs" className={styles.join}>
              {t("home.joinCandidate")}
            </Link>
          </div>
        </div>
        <div className={styles.visual}>
          <Image src="/hero-handshake.jpg" alt={t("home.heroAlt")} width={1600} height={1067} priority />
        </div>
      </section>

      <form className={styles.homeSearch} action="/hire">
        <label className={styles.searchTerm}>
          <span className={styles.srOnly}>Skills, occupation, or job title</span>
          <input name="q" placeholder="Search skills, occupations, or job titles" />
        </label>
        <label className={styles.searchCounty}>
          <span className={styles.srOnly}>County</span>
          <select name="county" defaultValue="">
            <option value="">All counties</option>
            {counties.map((county) => <option key={county}>{county}</option>)}
          </select>
        </label>
        <button type="submit">Search talent</button>
      </form>

      <section className={styles.section}>
        <h2 className={styles.heading}>{t("home.exploreTitle")}</h2>
        <p className={styles.subhead}>{t("home.exploreLead")}</p>
        <div className={styles.categories}>
          {categories.map((category) => {
            const Icon = icons[category.id];
            return (
              <article key={category.id} className={styles.category}>
                <div className={styles.categoryHead}>
                  <Icon size={18} aria-hidden="true" />
                  <h3>{category.title}</h3>
                </div>
                <p className={styles.blurb}>{category.blurb}</p>
                {category.fields.map((field) => (
                  <Link
                    key={field.name}
                    className={styles.row}
                    href={`/hire?category=${category.id}&field=${encodeURIComponent(field.name)}`}
                  >
                    <span>{field.name}</span>
                    <span className={styles.pill}>{field.rate}</span>
                  </Link>
                ))}
              </article>
            );
          })}
        </div>
      </section>

      <section className={`${styles.section} ${styles.band}`}>
        <h2 className={styles.heading}>Featured talent</h2>
        <p className={styles.subhead}>Explore profiles currently available in the Talent Link marketplace.</p>
        {featuredTalent.length ? (
          <div className={styles.featuredGrid}>
            {featuredTalent.map((person) => <CandidateCard key={person.id} person={person} />)}
          </div>
        ) : (
          <div className={styles.emptyTalent}>
            <EmptyState
              title="No published profiles yet"
              description="Candidate profiles will appear here as people publish them."
              action={{ label: "Browse all talent", href: "/find-talent" }}
            />
          </div>
        )}
        <div className={styles.center}><Link className={styles.testimony} href="/find-talent">Browse all talent</Link></div>
      </section>

      <section className={`${styles.section} ${styles.band}`}>
        <h2 className={styles.heading}>{t("home.whyTitle")}</h2>
        <p className={styles.subhead}>{t("home.whyLead")}</p>
        <div className={styles.reasons}>
          {reasons.map((reason) => (
            <article key={reason.title} className={styles.reason}>
              <div className={styles.icon}>
                <reason.icon size={22} aria-hidden="true" />
              </div>
              <h3>{reason.title}</h3>
              <p>{reason.body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className={`${styles.section} ${styles.band}`}>
        <h2 className={styles.heading}>{t("home.reviewsTitle")}</h2>
        <p className={styles.subhead}>{t("home.reviewsLead")}</p>
        {params.testimony === "1" ? <p className={styles.subhead}>{t("home.testimonySaved")}</p> : null}
        <div className={styles.reviews}>
          {testimonies.map((item) => (
            <article key={item.id} className={styles.review}>
              <div className={styles.person}>
                <span className={styles.avatar}>
                  <UserRound size={20} aria-hidden="true" />
                </span>
                <p>
                  <strong>{item.name}</strong>
                  <span>{item.roleLine}</span>
                </p>
              </div>
              <Stars rating={item.rating} />
              <p className={styles.quote}>&ldquo;{item.quote}&rdquo;</p>
            </article>
          ))}
        </div>
        <div className={styles.center}>
          <Link className={styles.testimony} href="/testimony">
            {t("home.addTestimony")}
          </Link>
        </div>
      </section>

      <section className={styles.cta}>
        <div className={styles.ctaInner}>
          <h2 className={styles.heading}>{t("home.ctaTitle")}</h2>
          <p className={styles.subhead}>{t("home.ctaLead")}</p>
          <div className={styles.ctaActions}>
            <AuthLink mode="sign-up" role="candidate" href="/register/candidate" className={styles.register}>
              {t("home.register")}
            </AuthLink>
            <Link className={styles.post} href="/register/employer">
              {t("home.postJob")}
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
