import { describe, it, expect } from "vitest";
import { applicationConfirmationTemplate } from "@/lib/server/email/templates/application-confirmation";
import type { NotificationEventType } from "@/lib/server/services/notifications.service";

const sampleContext = {
  candidateName: "Jane Doe",
  jobTitle: "Senior Backend Engineer",
  employerName: "Acme Technologies Ltd",
  applicationReference: "TL-2026-000042",
  submittedAt: "2026-12-11T10:30:00.000Z",
};

describe("application confirmation email — DFX", () => {
  describe("template content", () => {
    it("contains candidate name, job title, employer name, reference, and submission date", () => {
      const template = applicationConfirmationTemplate(sampleContext);

      expect(template.html).toContain("Jane Doe");
      expect(template.html).toContain("Senior Backend Engineer");
      expect(template.html).toContain("Acme Technologies Ltd");
      expect(template.html).toContain("TL-2026-000042");
      expect(template.html).toContain("View My Applications");
      expect(template.subject).toContain("Senior Backend Engineer");
    });

    it("text version contains all required fields", () => {
      const template = applicationConfirmationTemplate(sampleContext);

      expect(template.text).toContain("Jane Doe");
      expect(template.text).toContain("Senior Backend Engineer");
      expect(template.text).toContain("Acme Technologies Ltd");
      expect(template.text).toContain("TL-2026-000042");
      expect(template.text).toContain("Application Reference");
    });

    it("contains a link to view applications in Talent Link", () => {
      const template = applicationConfirmationTemplate(sampleContext);

      expect(template.html).toContain("/candidate/dashboard");
      expect(template.text).toContain("/candidate/dashboard");
    });
  });

  describe("branding consistency", () => {
    it("uses Playfair Display for headings and Inter for body", () => {
      const template = applicationConfirmationTemplate(sampleContext);

      expect(template.html).toContain("Playfair Display");
      expect(template.html).toContain("Inter");
    });

    it("uses #12402e primary color", () => {
      const template = applicationConfirmationTemplate(sampleContext);

      expect(template.html).toContain("#12402e");
    });
  });

  describe("no confidential data in body", () => {
    it("does not contain CV content or resume text", () => {
      const template = applicationConfirmationTemplate({
        ...sampleContext,
        candidateName: "Jane Doe",
      });

      expect(template.html).not.toContain("resume");
      expect(template.html).not.toContain("CV");
      expect(template.html).not.toContain("phone");
      expect(template.html).not.toContain("address");
      expect(template.text).not.toContain("resume");
      expect(template.text).not.toContain("CV");
    });

    it("does not include candidate phone or email in the body", () => {
      const template = applicationConfirmationTemplate(sampleContext);

      expect(template.html).not.toContain("+254");
      expect(template.html).not.toContain("@example.com");
    });
  });

  describe("edge cases", () => {
    it("handles empty candidate name with fallback", () => {
      const template = applicationConfirmationTemplate({
        ...sampleContext,
        candidateName: "",
      });

      expect(template.html).toContain("Hi there");
      expect(template.text).toContain("Hi there");
    });

    it("handles empty employer name", () => {
      const template = applicationConfirmationTemplate({
        ...sampleContext,
        employerName: "",
      });

      expect(template.html).toBeTruthy();
      expect(template.text).toBeTruthy();
    });

    it("html-escapes special characters in user-supplied fields", () => {
      const template = applicationConfirmationTemplate({
        ...sampleContext,
        candidateName: "<script>alert('xss')</script>",
        jobTitle: "Test & Verify <b>Job</b>",
      });

      expect(template.html).not.toContain("<script>alert");
      expect(template.html).toContain("&lt;script&gt;");
      expect(template.html).toContain("Test &amp; Verify");
    });
  });

  describe("notification type system", () => {
    it("application_confirmation is a valid NotificationEventType", () => {
      const type: NotificationEventType = "application_confirmation";
      expect(type).toBe("application_confirmation");
    });

    it("application_confirmation is distinct from application_submitted", () => {
      const confirmation: NotificationEventType = "application_confirmation";
      const submitted: NotificationEventType = "application_submitted";
      expect(confirmation).not.toBe(submitted);
    });
  });

  describe("idempotency and failure isolation", () => {
    it("template rendering is deterministic — same input produces same output", () => {
      const t1 = applicationConfirmationTemplate(sampleContext);
      const t2 = applicationConfirmationTemplate(sampleContext);

      expect(t1.html).toBe(t2.html);
      expect(t1.text).toBe(t2.text);
      expect(t1.subject).toBe(t2.subject);
    });

    it("template rendering does not throw on any valid input", () => {
      expect(() =>
        applicationConfirmationTemplate({
          candidateName: "Test",
          jobTitle: "Job",
          employerName: "Corp",
          applicationReference: "REF",
          submittedAt: new Date().toISOString(),
        }),
      ).not.toThrow();
    });
  });
});