import Image from "next/image";
import Link from "next/link";
import { AuthLink } from "@/components/AuthLink";
import { ArrowRight, Briefcase, MapPin, Search, Shield, Star, UserRound, Users, Zap } from "lucide-react";
import { CategoryCarousel } from "@/components/CategoryCarousel";
import { categories, counties } from "@/lib/marketplace/catalog";
import { listTestimonies, searchTalent, listJobs, getViewer } from "@/lib/marketplace/queries";
import { t } from "@/lib/messages";
import { Stars } from "@/components/Stars";
import { CandidateCard } from "@/components/ui/candidate-card";
import { EmptyState } from "@/components/ui/empty-state";
import styles from "./page.module.css";

const categoryImages: Record<string, string> = {
  artisans: "/categories/artisans.png",
  professionals: "/categories/professionals.png",
  informal: "/categories/informal.png",
  side: "/categories/side.png",
};
const reasons = [
  { icon: Shield, title: t("home.secureTitle"), body: t("home.secureBody") },
  { icon: Users, title: t("home.diverseTitle"), body: t("home.diverseBody") },
  { icon: Zap, title: t("home.instantTitle"), body: t("home.instantBody") },
];

export const dynamic = "force-dynamic";

export default async function HomePage({ searchParams }: { searchParams: Promise<{ testimony?: string }> }) {
  const params = await searchParams;
  const [testimonies, featured, jobs] = await Promise.all([listTestimonies(), searchTalent({}), listJobs()]);
  const featuredTalent = featured.slice(0, 3);
  const featuredJobs = jobs.slice(0, 3);
  const viewer = await getViewer();

  const showFindWork = !viewer || viewer.isAdmin || viewer.role === "candidate";
  const showFindTalent = !viewer || viewer.isAdmin || viewer.role === "employer";
  const showTalentSection = !viewer || viewer.isAdmin || viewer.role === "employer";
  const showJobsSection = !viewer || viewer.isAdmin || viewer.role === "candidate";

  const findWorkHref = viewer?.role === "candidate" ? "/candidate/jobs" : "/jobs";
  const findTalentHref = viewer?.role === "employer" ? "/employer/search" : "/hire";
  const searchAction = viewer?.role === "candidate" ? "/candidate/jobs" : viewer?.role === "employer" ? "/employer/search" : "/hire";
  const categoriesHref = viewer?.role === "candidate" ? "/candidate/jobs" : viewer?.role === "employer" ? "/employer/search" : "/hire";

  return (
    <div>
      <section className={styles.hero}>
        <Image className={styles.heroImage} src="/hero-handshake.jpg" alt={t("home.heroAlt")} fill priority sizes="100vw" />
        <div className={styles.heroShade} aria-hidden="true" />
        <div className={styles.heroInner}>
          <div className={styles.copy}>
            <p className={styles.eyebrowPill}>Kenya&apos;s trusted talent marketplace</p>
            <h1 className={styles.title}>The right talent.<br /><span className={styles.secondLine}>The right <span className={styles.accent}>opportunities.<svg viewBox="0 0 300 14" preserveAspectRatio="none" aria-hidden="true"><path d="M3 11C76 9 177 10 296 11" /></svg></span></span></h1>
            <p className={styles.lead}>{t("home.lead")}</p>
            <div className={styles.actions}>
              {showFindWork ? <Link className={styles.find} href={findWorkHref}>Find Work <ArrowRight size={17} aria-hidden="true" /></Link> : null}
              {showFindTalent ? <Link href={findTalentHref} className={styles.join}>Find Talent <ArrowRight size={17} aria-hidden="true" /></Link> : null}
            </div>
            <div className={styles.trustStrip}>
              <div className={styles.avatarStack} aria-hidden="true"><span>JM</span><span>AK</span><span>WN</span><span>+</span></div>
              <div className={styles.trustCopy}><strong>2,500+ verified professionals</strong><span><span className={styles.stars} aria-hidden="true"><Star size={12} fill="currentColor" /><Star size={12} fill="currentColor" /><Star size={12} fill="currentColor" /><Star size={12} fill="currentColor" /><Star size={12} fill="currentColor" /></span> 4.8/5 average rating <i>Illustrative</i></span></div>
            </div>
          </div>
        </div>
        <form className={styles.homeSearch} action={searchAction}>
          <label className={styles.searchTerm}>
            <Search size={19} aria-hidden="true" />
            <span className={styles.srOnly}>Skills, occupation, or job title</span>
            <input name="q" placeholder="Job title, skill, or keyword" />
          </label>
          <label className={styles.searchCounty}>
            <MapPin size={19} aria-hidden="true" />
            <span className={styles.srOnly}>County</span>
            <select name="county" defaultValue=""><option value="">All counties</option>{counties.map((county) => <option key={county}>{county}</option>)}</select>
          </label>
          <button type="submit"><Search size={17} aria-hidden="true" />Search</button>
        </form>
      </section>

      <section className={`${styles.section} ${styles.categorySection}`}>
        <p className={styles.kicker}>Explore the marketplace</p>
        <h2 className={styles.heading}>{t("home.exploreTitle")}</h2>
        <p className={styles.subhead}>{t("home.exploreLead")}</p>
        <CategoryCarousel
          categories={categories}
          images={categoryImages}
          classNames={{
            carousel: styles.carousel,
            viewport: styles.categories,
            track: styles.categoryTrack,
            tile: styles.category,
            number: styles.categoryNumber,
            content: styles.categoryContent,
            fields: styles.categoryFields,
            field: styles.categoryField,
            fieldRate: styles.categoryFieldRate,
            explore: styles.explore,
            controls: styles.carouselControls,
            arrow: styles.carouselArrow,
            dots: styles.carouselDots,
            dot: styles.carouselDot,
            dotActive: styles.carouselDotActive,
            srOnly: styles.srOnly,
          }}
        />
        <div className={styles.center}><Link className={styles.inlineLink} href={categoriesHref}>View all categories <ArrowRight size={16} aria-hidden="true" /></Link></div>
      </section>

      <section className={styles.howBand}>
        <div className={styles.section}>
          <p className={styles.kicker}>A simpler way to connect</p>
          <h2 className={styles.heading}>How it works</h2>
          <div className={styles.timeline}>
            {[
              { number: "01", title: "Create your profile", body: "Showcase your skills or tell employers what you need." },
              { number: "02", title: "Find your match", body: "Explore opportunities and discover skilled people across Kenya." },
              { number: "03", title: "Make it happen", body: "Connect directly and take the next step in your work." },
            ].map((step) => <article key={step.number} className={styles.step}><span>{step.number}</span><div><h3>{step.title}</h3><p>{step.body}</p></div></article>)}
          </div>
        </div>
      </section>

      <section className={styles.statsBand}>
        <div className={styles.statsBento}>
          <article className={styles.statLead}><p className={styles.kicker}>Growing together</p><strong>2,500+</strong><span>professionals on the path to their next opportunity</span><small>Illustrative community figure</small></article>
          <article className={styles.statTile}><strong>47</strong><span>counties represented</span></article>
          <article className={styles.statTile}><strong>4</strong><span>talent categories</span></article>
        </div>
      </section>

      {showTalentSection ? (
        <section className={`${styles.section} ${styles.featuredSection}`}>
          <p className={styles.kicker}>People ready to work</p>
          <h2 className={styles.heading}>Featured talent</h2>
          <p className={styles.subhead}>Explore profiles currently available in the Talent Link marketplace.</p>
          {featuredTalent.length ? <div className={styles.featuredGrid}>{featuredTalent.map((person) => <CandidateCard key={person.id} person={person} />)}</div> : <div className={styles.emptyTalent}><EmptyState title="No published profiles yet" description="Candidate profiles will appear here as people publish them." action={{ label: "Browse all talent", href: "/find-talent" }} /></div>}
          <div className={styles.center}><Link className={styles.testimony} href="/find-talent">Browse all talent</Link></div>
        </section>
      ) : null}
      {showJobsSection ? (
        <section className={`${styles.section} ${styles.featuredSection}`}>
          <p className={styles.kicker}>Opportunities waiting</p>
          <h2 className={styles.heading}>Featured jobs</h2>
          <p className={styles.subhead}>Explore recent opportunities posted by employers on Talent Link.</p>
          {featuredJobs.length ? <div className={styles.featuredGrid}>{featuredJobs.map((job) => (
            <article key={job.id} className={styles.reason}>
              <div className={styles.icon}><Briefcase size={22} aria-hidden="true" /></div>
              <h3>{job.title}</h3>
              <p>{job.employerName} &middot; {job.county} &middot; {job.employmentType}</p>
              <p className={styles.subhead}>{job.skills.slice(0, 4).join(", ")}</p>
            </article>
          ))}</div> : <div className={styles.emptyTalent}><EmptyState title="No jobs posted yet" description="Job opportunities will appear here as employers post them." action={{ label: "Browse all jobs", href: "/candidate/jobs" }} /></div>}
          <div className={styles.center}><Link className={styles.testimony} href="/candidate/jobs">Browse all jobs</Link></div>
        </section>
      ) : null}

      <section className={`${styles.section} ${styles.whySection}`}>
        <p className={styles.kicker}>Built for real opportunity</p>
        <h2 className={styles.heading}>{t("home.whyTitle")}</h2>
        <p className={styles.subhead}>{t("home.whyLead")}</p>
        <div className={styles.reasons}>{reasons.map((reason) => <article key={reason.title} className={styles.reason}><div className={styles.icon}><reason.icon size={22} aria-hidden="true" /></div><h3>{reason.title}</h3><p>{reason.body}</p></article>)}</div>
      </section>

      <section className={`${styles.section} ${styles.reviewsSection}`}>
        <p className={styles.kicker}>Stories from the community</p>
        <h2 className={styles.heading}>{t("home.reviewsTitle")}</h2>
        <p className={styles.subhead}>{t("home.reviewsLead")}</p>
        {params.testimony === "1" ? <p role="status" className={styles.subhead}>{t("home.testimonySaved")}</p> : null}
        <div className={styles.reviews}>{testimonies.map((item) => <article key={item.id} className={styles.review}><div className={styles.person}><span className={styles.avatar}><UserRound size={20} aria-hidden="true" /></span><p><strong>{item.name}</strong><span>{item.roleLine}</span></p></div><Stars rating={item.rating} /><p className={styles.quote}>&ldquo;{item.quote}&rdquo;</p></article>)}</div>
        <div className={styles.center}><Link className={styles.testimony} href="/testimony">{t("home.addTestimony")}</Link></div>
      </section>

      <section className={styles.cta}><div className={styles.ctaInner}><p className={styles.kicker}>Your next step starts here</p><h2 className={styles.heading}>{t("home.ctaTitle")}</h2><p className={styles.subhead}>{t("home.ctaLead")}</p><div className={styles.ctaActions}><AuthLink mode="sign-up" role="candidate" href="/register/candidate" className={styles.register}>{t("home.register")}</AuthLink><Link className={styles.post} href="/register/employer">{t("home.postJob")}</Link></div></div></section>
    </div>
  );
}
