"use client";

import { JobApplicationFlow } from "./applications/job-application-flow";
import { applyToJobV2 } from "@/lib/marketplace/actions";

export type JobApplicationFormProps = {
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
  hasResumeOnFile: boolean;
  prefilledCvContent: string | null;
  resumeDocumentId?: string | null;
};

export function JobApplicationForm({
  jobId,
  jobTitle,
  employerName,
  jobSkills,
  jobQualification,
  jobExperienceMinYears,
  candidateProfile,
  hasResumeOnFile,
  prefilledCvContent,
  resumeDocumentId,
}: JobApplicationFormProps) {
  return (
    <JobApplicationFlow
      jobId={jobId}
      jobTitle={jobTitle}
      employerName={employerName}
      jobSkills={jobSkills}
      jobQualification={jobQualification}
      jobExperienceMinYears={jobExperienceMinYears}
      candidateProfile={candidateProfile}
      hasResumeOnFile={hasResumeOnFile}
      prefilledCvContent={prefilledCvContent}
      resumeDocumentId={resumeDocumentId}
      onSubmit={(data) =>
        applyToJobV2({
          jobId,
          method: data.method,
          structuredData: data.structuredData,
          coverLetter: data.coverLetter,
          resumeFile: data.resumeFile,
          cvChoice: data.cvChoice,
          cvContent: data.cvContent,
        })
      }
    />
  );
}
