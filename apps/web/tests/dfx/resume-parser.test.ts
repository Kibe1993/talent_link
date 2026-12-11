import { describe, it, expect } from "vitest";
import { extractFields, emptyExtractedFields } from "@/lib/server/resume/field-extractors";
import { extract } from "@/lib/server/resume/resume-parser";

const resumeWithContact = `
Jane Doe
Software Engineer

Email: jane.doe@example.com
Phone: +254 700 123 456
Location: Nairobi, Kenya

Summary
Experienced full-stack developer with 8 years building web applications.

Skills
TypeScript, React, Node.js, PostgreSQL, Docker

Experience
Senior Engineer at Acme Ltd (2020-2024)
Developer at Tech Corp (2016-2020)

Education
BSc Computer Science, University of Nairobi (2016)
`;

const resumeWithoutEducation = `
John Smith
Data Analyst

john.smith@email.com
+1 555 123 4567

Objective
Analytical professional with a passion for data-driven decision making.

Skills
Python, SQL, Tableau, Excel
`;

const resumeWithDifferentLayout = `
CONTACT
=======
Email: alice@company.org
Address: Mombasa, Kenya
Phone: (254) 712-345-678

PROFILE
-------
Detail-oriented QA engineer with 5 years of experience.

TECHNICAL SKILLS
---------------
Cypress, Selenium, Jest, Postman
`;

describe("resume parser — DFX", () => {
  describe("extractFields — best-effort extraction", () => {
    it("extracts name, email, phone, skills from a structured resume", () => {
      const fields = extractFields(resumeWithContact);

      expect(fields.email).toBe("jane.doe@example.com");
      expect(fields.phone).toContain("254");
      expect(fields.skills).toEqual(
        expect.arrayContaining(["TypeScript", "React", "Node.js", "PostgreSQL", "Docker"]),
      );
      expect(fields.summary).toContain("Experienced full-stack developer");
    });

    it("extracts location from labelled line", () => {
      const fields = extractFields(resumeWithContact);
      expect(fields.location).toBe("Nairobi, Kenya");
    });

    it("extracts education section when present", () => {
      const fields = extractFields(resumeWithContact);
      expect(fields.education).toContain("University of Nairobi");
    });
  });

  describe("extractFields — no invention of missing data", () => {
    it("returns empty education when no education section exists", () => {
      const fields = extractFields(resumeWithoutEducation);

      expect(fields.email).toBe("john.smith@email.com");
      expect(fields.skills).toEqual(
        expect.arrayContaining(["Python", "SQL", "Tableau", "Excel"]),
      );
      expect(fields.education).toBe("");
    });

    it("returns empty strings/arrays for completely empty text", () => {
      const fields = extractFields("");

      expect(fields).toEqual(emptyExtractedFields);
    });

    it("returns empty strings/arrays for whitespace-only text", () => {
      const fields = extractFields("   \n\n   \t  \n  ");

      expect(fields).toEqual(emptyExtractedFields);
    });

    it("does not fabricate a name from email or phone lines", () => {
      const text = `
Contact Information
Email: nobody@example.com
Phone: +254 700 000 000
`;
      const fields = extractFields(text);

      expect(fields.email).toBe("nobody@example.com");
      expect(fields.fullName).toBe("");
    });
  });

  describe("extractFields — different layouts", () => {
    it("parses a resume with a different section structure", () => {
      const fields = extractFields(resumeWithDifferentLayout);

      expect(fields.email).toBe("alice@company.org");
      expect(fields.location).toBe("Mombasa, Kenya");
      expect(fields.skills).toEqual(
        expect.arrayContaining(["Cypress", "Selenium", "Jest", "Postman"]),
      );
    });
  });

  describe("extract — PDF parsing service", () => {
    it("returns unsupported for non-PDF mime type", async () => {
      const result = await extract(Buffer.from("test"), "text/plain");

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.reason).toBe("unsupported");
      }
    });

    it("returns parse_failed for corrupt PDF buffer within 15 s", async () => {
      const corruptPdf = Buffer.from("not a real pdf");
      const start = Date.now();
      const result = await extract(corruptPdf, "application/pdf");
      const elapsed = Date.now() - start;

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.reason).toBe("parse_failed");
      }
      expect(elapsed).toBeLessThan(15_000);
    });
  });
});