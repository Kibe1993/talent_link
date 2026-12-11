"use client";

import type { ApplicationStructuredData } from "@/lib/server/validations/application.schema";
import { FileList, type FileEntry } from "@/components/ui/file-list";
import { RequiredLabel } from "@/components/ui/required-label";
import styles from "./job-application-flow.module.css";

export type SectionProps = {
  data: ApplicationStructuredData;
  onChange: (data: ApplicationStructuredData) => void;
  fromProfile?: boolean;
  jobSkills?: string[];
  jobQualification?: string;
  jobExperienceMinYears?: number;
  fileEntries?: FileEntry[];
  onFileEntriesChange?: (entries: FileEntry[]) => void;
};

function update<K extends keyof ApplicationStructuredData>(
  data: ApplicationStructuredData,
  key: K,
  value: ApplicationStructuredData[K],
): ApplicationStructuredData {
  return { ...data, [key]: value };
}

export function PersonalSection({ data, onChange, fromProfile }: SectionProps) {
  const p = data.personal;
  return (
    <div className={styles.section}>
      <h3 className={styles.stepTitle}>Personal Information {fromProfile ? <span className={styles.fromProfile}>from profile</span> : null}</h3>
      <div className={styles.grid}>
        <div>
          <RequiredLabel label="Full name" required />
          <input value={p.fullName} onChange={(e) => onChange(update(data, "personal", { ...p, fullName: e.target.value }))} required />
        </div>
        <div>
          <RequiredLabel label="Email" required />
          <input type="email" value={p.email} onChange={(e) => onChange(update(data, "personal", { ...p, email: e.target.value }))} required />
        </div>
        <div>
          <RequiredLabel label="Phone" required />
          <input value={p.phone} onChange={(e) => onChange(update(data, "personal", { ...p, phone: e.target.value }))} required />
        </div>
        <div>
          <RequiredLabel label="Location" required />
          <input value={p.location} onChange={(e) => onChange(update(data, "personal", { ...p, location: e.target.value }))} required />
        </div>
      </div>
    </div>
  );
}

export function ProfessionalSection({ data, onChange, fromProfile, jobSkills }: SectionProps) {
  const p = data.professional;
  return (
    <div className={styles.section}>
      <h3 className={styles.stepTitle}>Professional Profile {fromProfile ? <span className={styles.fromProfile}>from profile</span> : null}</h3>
      {jobSkills && jobSkills.length > 0 ? <p className={styles.jobHint}>Required skills: {jobSkills.join(", ")}</p> : null}
      <div className={styles.grid}>
        <div>
          <RequiredLabel label="Professional title" required />
          <input value={p.title} onChange={(e) => onChange(update(data, "professional", { ...p, title: e.target.value }))} required />
        </div>
        <div>
          <RequiredLabel label="Skills (comma-separated)" required />
          <input value={p.skills.join(", ")} onChange={(e) => onChange(update(data, "professional", { ...p, skills: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) }))} required />
        </div>
        <div className={styles.full}>
          <RequiredLabel label="Professional summary" />
          <textarea value={p.summary} onChange={(e) => onChange(update(data, "professional", { ...p, summary: e.target.value }))} />
        </div>
        <div className={styles.full}>
          <RequiredLabel label="Work experience" />
          <textarea value={p.experience} onChange={(e) => onChange(update(data, "professional", { ...p, experience: e.target.value }))} />
        </div>
        <div>
          <RequiredLabel label="Years of experience" />
          <input value={p.yearsOfExperience} onChange={(e) => onChange(update(data, "professional", { ...p, yearsOfExperience: e.target.value }))} />
        </div>
      </div>
    </div>
  );
}

export function EducationSection({ data, onChange, fromProfile }: SectionProps) {
  const e = data.education;
  return (
    <div className={styles.section}>
      <h3 className={styles.stepTitle}>Education and Qualifications {fromProfile ? <span className={styles.fromProfile}>from profile</span> : null}</h3>
      <div className={styles.grid}>
        <div>
          <RequiredLabel label="Highest education level" required />
          <input value={e.highestLevel} onChange={(ev) => onChange(update(data, "education", { ...e, highestLevel: ev.target.value }))} required />
        </div>
        <div>
          <RequiredLabel label="Institution" required />
          <input value={e.institution} onChange={(ev) => onChange(update(data, "education", { ...e, institution: ev.target.value }))} required />
        </div>
        <div>
          <RequiredLabel label="Qualification or course" required />
          <input value={e.qualification} onChange={(ev) => onChange(update(data, "education", { ...e, qualification: ev.target.value }))} required />
        </div>
        <div>
          <RequiredLabel label="Graduation year" />
          <input value={e.graduationYear} onChange={(ev) => onChange(update(data, "education", { ...e, graduationYear: ev.target.value }))} />
        </div>
        <div className={styles.full}>
          <RequiredLabel label="Additional qualifications" />
          <input value={e.additional} onChange={(ev) => onChange(update(data, "education", { ...e, additional: ev.target.value }))} />
        </div>
      </div>
    </div>
  );
}

export function CertificationsSection({ data, onChange }: SectionProps) {
  const c = data.certifications;
  return (
    <div className={styles.section}>
      <h3 className={styles.stepTitle}>Certifications</h3>
      {c.items.map((item, index) => (
        <div className={styles.grid} key={index}>
          <div>
            <RequiredLabel label="Certification name" />
            <input value={item.name} onChange={(ev) => onChange(update(data, "certifications", { items: c.items.map((it, i) => i === index ? { ...it, name: ev.target.value } : it) }))} />
          </div>
          <div>
            <RequiredLabel label="Issuing organization" />
            <input value={item.issuer} onChange={(ev) => onChange(update(data, "certifications", { items: c.items.map((it, i) => i === index ? { ...it, issuer: ev.target.value } : it) }))} />
          </div>
          <div>
            <RequiredLabel label="Issue date" />
            <input value={item.issueDate} onChange={(ev) => onChange(update(data, "certifications", { items: c.items.map((it, i) => i === index ? { ...it, issueDate: ev.target.value } : it) }))} />
          </div>
          <div>
            <RequiredLabel label="Expiry date" />
            <input value={item.expiryDate} onChange={(ev) => onChange(update(data, "certifications", { items: c.items.map((it, i) => i === index ? { ...it, expiryDate: ev.target.value } : it) }))} />
          </div>
        </div>
      ))}
      <button type="button" className={styles.addBtn} onClick={() => onChange(update(data, "certifications", { items: [...c.items, { name: "", issuer: "", issueDate: "", expiryDate: "" }] }))}>Add certification</button>
    </div>
  );
}

export function DocumentsSection({ data, onChange, fileEntries, onFileEntriesChange }: SectionProps) {
  return (
    <div className={styles.section}>
      <h3 className={styles.stepTitle}>Supporting Documents</h3>
      <FileList
        label="CV or resume *"
        maxBytes={5_000_000}
        maxFiles={5}
        entries={fileEntries ?? []}
        onChange={(entries) => {
          onFileEntriesChange?.(entries);
          const validFile = entries.find((e) => !e.error);
          if (validFile) {
            onChange(update(data, "documents", { ...data.documents, resumeFileName: validFile.file.name }));
          }
        }}
      />
    </div>
  );
}

export function AdditionalSection({ data, onChange }: SectionProps) {
  const a = data.additional;
  return (
    <div className={styles.section}>
      <h3 className={styles.stepTitle}>Additional Information</h3>
      <div className={styles.full}>
        <RequiredLabel label="Cover letter or application statement" required />
        <textarea value={a.coverLetter} onChange={(e) => onChange(update(data, "additional", { ...a, coverLetter: e.target.value }))} required minLength={20} />
      </div>
      <div className={styles.full}>
        <RequiredLabel label="Additional relevant information" />
        <textarea value={a.additionalInfo} onChange={(e) => onChange(update(data, "additional", { ...a, additionalInfo: e.target.value }))} />
      </div>
      <div>
        <RequiredLabel label="Availability" />
        <input value={a.availability} onChange={(e) => onChange(update(data, "additional", { ...a, availability: e.target.value }))} />
      </div>
    </div>
  );
}