import type { ApplicationStructuredData } from "@/lib/server/validations/application.schema";

export type ApplicationSnapshot = {
  personal: ApplicationStructuredData["personal"];
  professional: ApplicationStructuredData["professional"];
  education: ApplicationStructuredData["education"];
  certifications: ApplicationStructuredData["certifications"];
  documents: ApplicationStructuredData["documents"];
  additional: ApplicationStructuredData["additional"];
  jobTitle: string;
  employerName: string;
  submittedAt: string;
  applicationReference: string;
};

export function buildSnapshot(input: {
  structuredData: ApplicationStructuredData;
  jobTitle: string;
  employerName: string;
  applicationReference: string;
}): ApplicationSnapshot {
  const { structuredData, jobTitle, employerName, applicationReference } = input;
  return {
    personal: { ...structuredData.personal },
    professional: { ...structuredData.professional, skills: [...structuredData.professional.skills] },
    education: { ...structuredData.education },
    certifications: { items: structuredData.certifications.items.map((item) => ({ ...item })) },
    documents: { ...structuredData.documents, additionalFileNames: [...structuredData.documents.additionalFileNames] },
    additional: { ...structuredData.additional },
    jobTitle,
    employerName,
    submittedAt: new Date().toISOString(),
    applicationReference,
  };
}

export function generateApplicationReference(sequence: number): string {
  const year = new Date().getFullYear();
  const padded = String(sequence).padStart(6, "0");
  return `TL-${year}-${padded}`;
}