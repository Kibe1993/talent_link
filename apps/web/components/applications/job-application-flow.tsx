"use client";

import { useState, useTransition } from "react";
import type { ApplicationStructuredData } from "@/lib/server/validations/application.schema";
import { applicationStructuredDataSchema } from "@/lib/server/validations/application.schema";
import { ApplicationMethodSelector, type ApplicationMethod } from "./application-method-selector";
import { PersonalSection, ProfessionalSection, EducationSection, CertificationsSection, DocumentsSection, AdditionalSection } from "./application-sections";
import { ApplicationReviewStep } from "./application-review-step";
import { FileList, type FileEntry } from "@/components/ui/file-list";
import styles from "./job-application-flow.module.css";

const emptyApplicationData: ApplicationStructuredData = {
  personal: { fullName: "", email: "", phone: "", location: "" },
  professional: { title: "", summary: "", skills: [], experience: "", yearsOfExperience: "" },
  education: { highestLevel: "", institution: "", qualification: "", graduationYear: "", additional: "" },
  certifications: { items: [] },
  documents: { resumeFileName: "", additionalFileNames: [] },
  additional: { coverLetter: "", additionalInfo: "", availability: "" },
};

export type JobApplicationFlowProps = {
  jobId: string;
  jobTitle: string;
  employerName: string;
  jobSkills?: string[];
  jobQualification?: string;
  jobExperienceMinYears?: number;
  candidateProfile?: {
    name: string;
    email: string;
    phone: string;
    county: string;
    headline: string;
    bio: string;
    skills: string[];
  } | null;
  onSubmit: (data: {
    method: ApplicationMethod;
    structuredData: ApplicationStructuredData;
    coverLetter: string;
    resumeFile: File | null;
  }) => Promise<{ ok: boolean; error?: string; reference?: string }>;
};

export function JobApplicationFlow({ jobId, jobTitle, employerName, jobSkills, jobQualification, jobExperienceMinYears, candidateProfile, onSubmit }: JobApplicationFlowProps) {
  const [method, setMethod] = useState<ApplicationMethod | null>(null);
  const [step, setStep] = useState(0);
  const [data, setData] = useState<ApplicationStructuredData>(emptyApplicationData);
  const [fileEntries, setFileEntries] = useState<FileEntry[]>([]);
  const [resumeEntries, setResumeEntries] = useState<FileEntry[]>([]);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [pending, startTransition] = useTransition();

  function selectMethod(m: ApplicationMethod) {
    setMethod(m);
    if (m === "profile" && candidateProfile) {
      setData({
        ...emptyApplicationData,
        personal: {
          fullName: candidateProfile.name,
          email: candidateProfile.email,
          phone: candidateProfile.phone,
          location: candidateProfile.county,
        },
        professional: {
          ...emptyApplicationData.professional,
          title: candidateProfile.headline,
          summary: candidateProfile.bio,
          skills: candidateProfile.skills,
        },
      });
    }
    setStep(1);
  }

  function next() { setStep((s) => Math.min(s + 1, 7)); setError(""); }
  function back() { setStep((s) => Math.max(s - 1, 0)); setError(""); }

  function handleSubmit() {
    const parsed = applicationStructuredDataSchema.safeParse(data);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Please complete all required fields.");
      return;
    }
    const resumeFile = resumeEntries.find((e) => !e.error)?.file ?? null;
    if (method === "resume" && !resumeFile) {
      setError("Please upload a resume.");
      return;
    }
    startTransition(async () => {
      const result = await onSubmit({
        method: method ?? "profile",
        structuredData: parsed.data,
        coverLetter: parsed.data.additional.coverLetter,
        resumeFile,
      });
      if (result.ok) {
        setSuccess(`Application submitted successfully. Reference: ${result.reference ?? "N/A"}`);
        setStep(8);
      } else {
        setError(result.error ?? "Submission failed. Please try again.");
      }
    });
  }

  if (success && step === 8) {
    return (
      <div className={styles.wrap}>
        <div className={styles.successBox}>
          <h3>Application Submitted!</h3>
          <p>{success}</p>
          <p>You will receive a confirmation email at your registered email address.</p>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.wrap}>
      <div className={styles.header}>
        <h2>Apply for: {jobTitle}</h2>
        <p className={styles.employerName}>{employerName}</p>
      </div>
      {error ? <p className={styles.error}>{error}</p> : null}
      <div className={styles.body}>
        {step === 0 ? <ApplicationMethodSelector method={method} onSelect={selectMethod} /> : null}
        {step === 1 ? <PersonalSection data={data} onChange={setData} fromProfile={method === "profile"} /> : null}
        {step === 2 ? <ProfessionalSection data={data} onChange={setData} fromProfile={method === "profile"} jobSkills={jobSkills} /> : null}
        {step === 3 ? <EducationSection data={data} onChange={setData} fromProfile={method === "profile"} /> : null}
        {step === 4 ? <CertificationsSection data={data} onChange={setData} /> : null}
        {step === 5 ? (
          <>
            <DocumentsSection data={data} onChange={setData} fileEntries={resumeEntries} onFileEntriesChange={setResumeEntries} />
            <div className={styles.extraFiles}>
              <FileList label="Additional supporting documents" maxBytes={5_000_000} maxFiles={5} entries={fileEntries} onChange={setFileEntries} />
            </div>
          </>
        ) : null}
        {step === 6 ? <AdditionalSection data={data} onChange={setData} /> : null}
        {step === 7 ? <ApplicationReviewStep data={data} onEdit={(s) => setStep(s)} /> : null}
      </div>
      {step > 0 && step < 8 ? (
        <div className={styles.actions}>
          {step > 1 ? <button type="button" className={styles.secondary} onClick={back}>Back</button> : null}
          {step < 7 ? <button type="button" onClick={next}>Continue</button> : null}
          {step === 7 ? <button type="button" className={styles.submitBtn} disabled={pending} onClick={handleSubmit}>{pending ? "Submitting..." : "Submit Application"}</button> : null}
        </div>
      ) : null}
    </div>
  );
}