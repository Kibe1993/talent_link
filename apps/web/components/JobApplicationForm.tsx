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
};

export function JobApplicationForm({
  jobId,
  jobTitle,
  employerName,
  jobSkills,
  jobQualification,
  jobExperienceMinYears,
  candidateProfile,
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
      onSubmit={(data) =>
        applyToJobV2({
          jobId,
          method: data.method,
          structuredData: data.structuredData,
          coverLetter: data.coverLetter,
          resumeFile: data.resumeFile,
        })
      }
    />
  );
}
