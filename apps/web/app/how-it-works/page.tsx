import Link from "next/link";
import styles from "../public-info.module.css";
import { getOptionalViewer } from "@/lib/marketplace/queries";

export const dynamic = "force-dynamic";

export default async function HowItWorksPage() {
  const viewer = await getOptionalViewer();
  const showCandidate = !viewer || viewer.isAdmin || viewer.role === "candidate";
  const showEmployer = !viewer || viewer.isAdmin || viewer.role === "employer";

  const candidateOnboarded = !viewer || viewer.isAdmin || viewer.memberships.includes("candidate");
  const employerOnboarded = !viewer || viewer.isAdmin || viewer.memberships.includes("employer");

  return (
    <div className={styles.page}>
      <p className={styles.eyebrow}>Talent Link guide</p>
      <h1 className={styles.title}>A straightforward way to connect</h1>
      <p className={styles.lead}>Talent Link brings candidate profiles and employer discovery together. Current marketplace actions run through the existing account, profile, search and package flows.</p>
      <div className={styles.grid}>
        {showCandidate ? (
          <section className={styles.card}>
            <h2>For candidates</h2>
            <ul>
              <li>Create a candidate account and add your professional details.</li>
              <li>Choose the profile information and documents you want to share.</li>
              <li>Keep your profile up to date so employers can find relevant experience.</li>
            </ul>
            <div className={styles.actions}>
              {candidateOnboarded ? (
                <>
                  <Link className={styles.button} href="/candidate/jobs">Browse jobs</Link>
                  <Link className={`${styles.button} ${styles.secondary}`} href="/candidate/profile">Manage profile</Link>
                </>
              ) : (
                <Link className={styles.button} href="/auth/candidate/continue">Continue onboarding</Link>
              )}
            </div>
          </section>
        ) : null}
        {showEmployer ? (
          <section className={styles.card}>
            <h2>For employers</h2>
            <ul>
              <li>Browse talent by the search fields currently available.</li>
              <li>Open public profile previews and review package access details.</li>
              <li>Post an opportunity through the employer account flow.</li>
            </ul>
            <div className={styles.actions}>
              {employerOnboarded ? (
                <>
                  <Link className={styles.button} href="/employer/search">Find talent</Link>
                  <Link className={`${styles.button} ${styles.secondary}`} href="/employer/jobs">Browse opportunities</Link>
                </>
              ) : (
                <Link className={styles.button} href="/auth/employer/continue">Continue onboarding</Link>
              )}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}
