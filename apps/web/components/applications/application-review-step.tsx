"use client";

import type { ApplicationStructuredData } from "@/lib/server/validations/application.schema";
import styles from "./job-application-flow.module.css";

export function ApplicationReviewStep({ data, onEdit }: {
  data: ApplicationStructuredData;
  onEdit: (step: number) => void;
}) {
  return (
    <div className={styles.section}>
      <h3 className={styles.stepTitle}>Review Your Application</h3>
      <p className={styles.reviewHint}>Check your information below. Click any section to edit it before submitting.</p>
      <div className={styles.reviewGrid}>
        <button type="button" className={styles.reviewCard} onClick={() => onEdit(1)}>
          <h4>Personal Information</h4>
          <p>{data.personal.fullName} — {data.personal.email}</p>
          <span className={styles.editLink}>Edit</span>
        </button>
        <button type="button" className={styles.reviewCard} onClick={() => onEdit(2)}>
          <h4>Professional Profile</h4>
          <p>{data.professional.title} · {data.professional.skills.length} skills</p>
          <span className={styles.editLink}>Edit</span>
        </button>
        <button type="button" className={styles.reviewCard} onClick={() => onEdit(3)}>
          <h4>Education</h4>
          <p>{data.education.highestLevel} — {data.education.institution}</p>
          <span className={styles.editLink}>Edit</span>
        </button>
        <button type="button" className={styles.reviewCard} onClick={() => onEdit(4)}>
          <h4>Certifications</h4>
          <p>{data.certifications.items.length} certifications</p>
          <span className={styles.editLink}>Edit</span>
        </button>
        <button type="button" className={styles.reviewCard} onClick={() => onEdit(5)}>
          <h4>Documents</h4>
          <p>{data.documents.resumeFileName || "No resume"}</p>
          <span className={styles.editLink}>Edit</span>
        </button>
        <button type="button" className={styles.reviewCard} onClick={() => onEdit(6)}>
          <h4>Additional Information</h4>
          <p>{data.additional.coverLetter.slice(0, 60)}{data.additional.coverLetter.length > 60 ? "..." : ""}</p>
          <span className={styles.editLink}>Edit</span>
        </button>
      </div>
    </div>
  );
}