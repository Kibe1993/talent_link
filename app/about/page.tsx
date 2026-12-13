import Link from "next/link";
import { MapPin, UsersRound, BriefcaseBusiness } from "lucide-react";
import styles from "../public-info.module.css";

export default function AboutPage() {
  return (
    <div className={styles.page}>
      <p className={styles.eyebrow}>About Talent Link</p>
      <h1 className={styles.title}>Opening paths between talent and opportunity</h1>
      <p className={styles.lead}>Talent Link is a Kenya-focused talent marketplace for professionals, skilled workers, artisans and employers. It gives candidates a place to present their experience and helps organizations discover people across the country.</p>
      <div className={styles.grid}>
        <section className={styles.card}><MapPin size={24} color="var(--blue)" aria-hidden="true" /><h2>Rooted in Kenya</h2><p>Explore talent and opportunities by county through the marketplace’s existing search and listings.</p></section>
        <section className={styles.card}><UsersRound size={24} color="var(--blue)" aria-hidden="true" /><h2>For a broad range of skills</h2><p>Candidate categories span practical trades, professional fields and other work backgrounds.</p></section>
        <section className={styles.card}><BriefcaseBusiness size={24} color="var(--blue)" aria-hidden="true" /><h2>Built for connection</h2><p>Candidate profiles, employer access and job listings are part of one continuing platform.</p></section>
        <section className={styles.card}><h2>Get in touch</h2><p>Questions or feedback? Contact the Talent Link team.</p><div className={styles.actions}><Link className={styles.button} href="/contact">Contact us</Link></div></section>
      </div>
    </div>
  );
}
