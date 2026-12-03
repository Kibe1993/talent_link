import Link from "next/link";
import { Briefcase, MapPin, Clock, Calendar, Award, ArrowRight } from "lucide-react";
import type { Job } from "@/lib/marketplace/types";
import styles from "./job-card.module.css";

const categoryLabels: Record<string, string> = {
  artisans: "Artisans",
  professionals: "Professionals",
  informal: "Informal Sector",
  side: "Side Hustles",
};

const employmentLabels: Record<string, string> = {
  "full-time": "Full Time",
  "part-time": "Part Time",
  contract: "Contract",
  casual: "Casual",
  internship: "Internship",
  attachment: "Attachment",
};

export function JobCard({ job, href }: { job: Job; href?: string }) {
  const deadline = job.applicationDeadline
    ? new Date(job.applicationDeadline + "T23:59:59Z").toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" })
    : null;
  const detailHref = href ?? `/candidate/jobs/${job.id}`;

  return (
    <article className={styles.card}>
      <div className={`${styles.banner} ${styles[`cat-${job.category}`] ?? ""}`}>
        <Briefcase size={28} aria-hidden="true" />
        <span className={styles.categoryLabel}>{categoryLabels[job.category] ?? job.category}</span>
      </div>
      <div className={styles.body}>
        <h3 className={styles.title}>{job.title}</h3>
        <div className={styles.employer}>
          <Briefcase size={14} aria-hidden="true" />
          <span>{job.employerName}</span>
        </div>
        <div className={styles.meta}>
          <span className={styles.metaItem}><MapPin size={14} aria-hidden="true" /> {job.county}</span>
          <span className={styles.metaItem}><Clock size={14} aria-hidden="true" /> {employmentLabels[job.employmentType] ?? job.employmentType}</span>
          <span className={styles.metaItem}><Award size={14} aria-hidden="true" /> {job.experienceMinYears}+ yrs</span>
        </div>
        <p className={styles.description}>{job.description}</p>
        {job.skills.length > 0 ? (
          <div className={styles.skills}>
            {job.skills.slice(0, 5).map((skill) => (
              <span key={skill} className={styles.skill}>{skill}</span>
            ))}
          </div>
        ) : null}
        <div className={styles.footer}>
          {deadline ? (
            <span className={styles.deadline}><Calendar size={13} aria-hidden="true" /> Apply by {deadline}</span>
          ) : (
            <span className={styles.deadline}>Open until filled</span>
          )}
          <Link className={styles.viewLink} href={detailHref}>View Details <ArrowRight size={15} aria-hidden="true" /></Link>
        </div>
      </div>
    </article>
  );
}