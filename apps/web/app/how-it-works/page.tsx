import Link from "next/link";
import styles from "../public-info.module.css";

export default function HowItWorksPage() {
  return (
    <div className={styles.page}>
      <p className={styles.eyebrow}>Talent Link guide</p>
      <h1 className={styles.title}>A straightforward way to connect</h1>
      <p className={styles.lead}>Talent Link brings candidate profiles and employer discovery together. Current marketplace actions run through the existing account, profile, search and package flows.</p>
      <div className={styles.grid}>
        <section className={styles.card}>
          <h2>For candidates</h2>
          <ul>
            <li>Create a candidate account and add your professional details.</li>
            <li>Choose the profile information and documents you want to share.</li>
            <li>Keep your profile up to date so employers can find relevant experience.</li>
          </ul>
          <div className={styles.actions}><Link className={styles.button} href="/get-started/candidate">Create a candidate account</Link><Link className={`${styles.button} ${styles.secondary}`} href="/get-hired">Manage a profile</Link></div>
        </section>
        <section className={styles.card}>
          <h2>For employers</h2>
          <ul>
            <li>Browse talent by the search fields currently available.</li>
            <li>Open public profile previews and review package access details.</li>
            <li>Post an opportunity through the employer account flow.</li>
          </ul>
          <div className={styles.actions}><Link className={styles.button} href="/hire">Find talent</Link><Link className={`${styles.button} ${styles.secondary}`} href="/jobs">Browse opportunities</Link></div>
        </section>
      </div>
    </div>
  );
}
