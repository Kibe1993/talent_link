import { z } from "zod";

export const personalSectionSchema = z.object({
  fullName: z.string().min(2, "Full name is required."),
  email: z.string().email("A valid email address is required."),
  phone: z.string().min(9, "A valid phone number is required."),
  location: z.string().min(1, "Location is required."),
});

export const professionalSectionSchema = z.object({
  title: z.string().min(2, "Professional title is required."),
  summary: z.string().optional().default(""),
  skills: z.array(z.string()).min(1, "At least one skill is required."),
  experience: z.string().optional().default(""),
  yearsOfExperience: z.string().optional().default(""),
});

export const educationSectionSchema = z.object({
  highestLevel: z.string().min(1, "Highest education level is required."),
  institution: z.string().min(1, "Institution is required."),
  qualification: z.string().min(1, "Qualification or course is required."),
  graduationYear: z.string().optional().default(""),
  additional: z.string().optional().default(""),
});

export const certificationItemSchema = z.object({
  name: z.string().optional().default(""),
  issuer: z.string().optional().default(""),
  issueDate: z.string().optional().default(""),
  expiryDate: z.string().optional().default(""),
});

export const certificationsSectionSchema = z.object({
  items: z.array(certificationItemSchema).default([]),
});

export const documentsSectionSchema = z.object({
  resumeFileName: z.string().optional().default(""),
  additionalFileNames: z.array(z.string()).default([]),
});

export const cvChoiceSchema = z.enum(["written", "prefilled"]);
export const cvContentSchema = z.string().min(1, "CV content is required.");
export const applicationCvSchema = z.object({
  cvChoice: cvChoiceSchema,
  cvContent: z.string(),
});

export const additionalSectionSchema = z.object({
  coverLetter: z.string().min(20, "A cover letter or application statement is required (at least 20 characters)."),
  additionalInfo: z.string().optional().default(""),
  availability: z.string().optional().default(""),
});

export const applicationStructuredDataSchema = z.object({
  personal: personalSectionSchema,
  professional: professionalSectionSchema,
  education: educationSectionSchema,
  certifications: certificationsSectionSchema,
  documents: documentsSectionSchema,
  additional: additionalSectionSchema,
});

export type ApplicationStructuredData = z.infer<typeof applicationStructuredDataSchema>;
export type PersonalSection = z.infer<typeof personalSectionSchema>;
export type ProfessionalSection = z.infer<typeof professionalSectionSchema>;
export type EducationSection = z.infer<typeof educationSectionSchema>;
export type CertificationsSection = z.infer<typeof certificationsSectionSchema>;
export type DocumentsSection = z.infer<typeof documentsSectionSchema>;
export type AdditionalSection = z.infer<typeof additionalSectionSchema>;export type CvChoice = z.infer<typeof cvChoiceSchema>;
export type ApplicationCv = z.infer<typeof applicationCvSchema>;