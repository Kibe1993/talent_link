import { describe, it, expect } from "vitest";
import { buildSnapshot, generateApplicationReference } from "@/lib/marketplace/application-snapshot";
import type { ApplicationStructuredData } from "@/lib/server/validations/application.schema";

const sampleData: ApplicationStructuredData = {
  personal: { fullName: "Jane Doe", email: "jane@example.com", phone: "+254700000000", location: "Nairobi" },
  professional: { title: "Senior Developer", summary: "Experienced full-stack developer.", skills: ["TypeScript", "React", "Node.js"], experience: "10 years", yearsOfExperience: "10" },
  education: { highestLevel: "Degree", institution: "University of Nairobi", qualification: "BSc Computer Science", graduationYear: "2015", additional: "" },
  certifications: { items: [{ name: "AWS Certified", issuer: "Amazon", issueDate: "2023-01-01", expiryDate: "" }] },
  documents: { resumeFileName: "jane-doe-resume.pdf", additionalFileNames: ["cover-letter.pdf"] },
  additional: { coverLetter: "I am excited to apply for this position.", additionalInfo: "", availability: "Immediate" },
};

describe("application snapshot immutability — DFX", () => {
  describe("buildSnapshot", () => {
    it("creates a deep copy — mutating source does not affect snapshot", () => {
      const source: ApplicationStructuredData = {
        ...sampleData,
        personal: { ...sampleData.personal },
        professional: { ...sampleData.professional, skills: [...sampleData.professional.skills] },
        education: { ...sampleData.education },
        certifications: { items: [...sampleData.certifications.items] },
        documents: { ...sampleData.documents, additionalFileNames: [...sampleData.documents.additionalFileNames] },
        additional: { ...sampleData.additional },
      };

      const snapshot = buildSnapshot({
        structuredData: source,
        jobTitle: "Senior Engineer",
        employerName: "Acme Ltd",
        applicationReference: "TL-2026-000001",
      });

      source.personal.fullName = "CHANGED";
      source.professional.skills.push("CHANGED");
      source.certifications.items.push({ name: "CHANGED", issuer: "", issueDate: "", expiryDate: "" });
      source.documents.additionalFileNames.push("CHANGED");

      expect(snapshot.personal.fullName).toBe("Jane Doe");
      expect(snapshot.professional.skills).toEqual(["TypeScript", "React", "Node.js"]);
      expect(snapshot.certifications.items).toHaveLength(1);
      expect(snapshot.certifications.items[0]?.name).toBe("AWS Certified");
      expect(snapshot.documents.additionalFileNames).toEqual(["cover-letter.pdf"]);
    });

    it("snapshot captures job metadata and reference", () => {
      const snapshot = buildSnapshot({
        structuredData: sampleData,
        jobTitle: "Backend Engineer",
        employerName: "Tech Corp",
        applicationReference: "TL-2026-000042",
      });

      expect(snapshot.jobTitle).toBe("Backend Engineer");
      expect(snapshot.employerName).toBe("Tech Corp");
      expect(snapshot.applicationReference).toBe("TL-2026-000042");
      expect(snapshot.submittedAt).toBeTruthy();
      expect(new Date(snapshot.submittedAt).toISOString()).toBe(snapshot.submittedAt);
    });

    it("editing profile after snapshot creation does not change snapshot", () => {
      const originalData: ApplicationStructuredData = {
        ...sampleData,
        personal: { ...sampleData.personal, phone: "+254700111111" },
      };

      const snapshot = buildSnapshot({
        structuredData: originalData,
        jobTitle: "DevOps Engineer",
        employerName: "Cloud Inc",
        applicationReference: "TL-2026-000010",
      });

      const editedData: ApplicationStructuredData = {
        ...originalData,
        personal: { ...originalData.personal, phone: "+254700999999" },
      };

      expect(snapshot.personal.phone).toBe("+254700111111");
      expect(editedData.personal.phone).toBe("+254700999999");
    });
  });

  describe("generateApplicationReference", () => {
    it("formats as TL-{year}-{6-digit padded sequence}", () => {
      const ref = generateApplicationReference(1);
      const year = new Date().getFullYear();
      expect(ref).toBe(`TL-${year}-000001`);
    });

    it("pads sequence to 6 digits", () => {
      const ref = generateApplicationReference(12345);
      const year = new Date().getFullYear();
      expect(ref).toBe(`TL-${year}-012345`);
    });

    it("does not truncate sequences longer than 6 digits", () => {
      const ref = generateApplicationReference(1234567);
      const year = new Date().getFullYear();
      expect(ref).toBe(`TL-${year}-1234567`);
    });

    it("produces unique references for different sequences", () => {
      const ref1 = generateApplicationReference(1);
      const ref2 = generateApplicationReference(2);
      expect(ref1).not.toBe(ref2);
    });
  });
});