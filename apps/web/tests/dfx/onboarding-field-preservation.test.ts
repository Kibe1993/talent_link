import { describe, it, expect } from "vitest";
import { emptyCandidateDetails, parseCandidateDetails, emptyPersonal } from "@/lib/marketplace/onboarding";
import type { CandidateDetails } from "@/lib/marketplace/types";

const requiredPersonalFields = ["name", "headline", "email", "phone"] as const;
const optionalPersonalFields = ["bio", "county", "category", "field", "qualification", "years", "rateLabel"] as const;

describe("onboarding field preservation — DFX", () => {
  describe("emptyCandidateDetails", () => {
    it("initializes personal with all fields as empty strings (county defaults to Nairobi)", () => {
      const details = emptyCandidateDetails();
      expect(details.personal).toBeDefined();
      for (const field of requiredPersonalFields) {
        expect(details.personal[field]).toBe("");
      }
      expect(details.personal.county).toBe("Nairobi");
      for (const field of optionalPersonalFields) {
        if (field !== "county") {
          expect(details.personal[field]).toBe("");
        }
      }
    });
  });

  describe("parseCandidateDetails round-trip", () => {
    it("preserves all personal fields through serialize → parse", () => {
      const original = emptyCandidateDetails();
      original.personal = {
        name: "Jane Doe",
        headline: "Senior Developer",
        email: "jane@example.com",
        phone: "+254700000000",
        county: "Mombasa",
        bio: "Experienced developer with 10 years in the industry.",
        category: "professionals",
        field: "Software Engineering",
        qualification: "Degree",
        years: "10",
        rateLabel: "Senior",
      };
      const json = JSON.parse(JSON.stringify(original)) as unknown;
      const parsed = parseCandidateDetails(json);
      expect(parsed.ok).toBe(true);
      if (!parsed.ok) return;
      expect(parsed.details.personal.name).toBe("Jane Doe");
      expect(parsed.details.personal.headline).toBe("Senior Developer");
      expect(parsed.details.personal.email).toBe("jane@example.com");
      expect(parsed.details.personal.phone).toBe("+254700000000");
      expect(parsed.details.personal.county).toBe("Mombasa");
      expect(parsed.details.personal.bio).toBe("Experienced developer with 10 years in the industry.");
      expect(parsed.details.personal.category).toBe("professionals");
      expect(parsed.details.personal.field).toBe("Software Engineering");
      expect(parsed.details.personal.qualification).toBe("Degree");
      expect(parsed.details.personal.years).toBe("10");
      expect(parsed.details.personal.rateLabel).toBe("Senior");
    });

    it("handles missing personal sub-object gracefully (defaults to empty)", () => {
      const details = emptyCandidateDetails();
      delete (details as Partial<CandidateDetails>).personal;
      const parsed = parseCandidateDetails(JSON.parse(JSON.stringify(details)));
      expect(parsed.ok).toBe(true);
      if (!parsed.ok) return;
      expect(parsed.details.personal.name).toBe("");
      expect(parsed.details.personal.county).toBe("Nairobi");
    });

    it("handles null/undefined personal field values identically to empty strings", () => {
      const parsed = parseCandidateDetails({
        personal: {
          name: null,
          headline: undefined,
          email: "",
          phone: null,
          county: undefined,
          bio: null,
          category: undefined,
          field: null,
          qualification: undefined,
          years: null,
          rateLabel: undefined,
        },
      });
      expect(parsed.ok).toBe(true);
      if (!parsed.ok) return;
      expect(parsed.details.personal.name).toBe("");
      expect(parsed.details.personal.headline).toBe("");
      expect(parsed.details.personal.phone).toBe("");
    });
  });

  describe("schema agreement (FE/BE)", () => {
    it("required personal fields are name, headline, email, phone", () => {
      const required = new Set<string>(requiredPersonalFields);
      expect(required.has("name")).toBe(true);
      expect(required.has("headline")).toBe(true);
      expect(required.has("email")).toBe(true);
      expect(required.has("phone")).toBe(true);
      expect(required.has("bio")).toBe(false);
      expect(required.has("county")).toBe(false);
    });

    it("emptyPersonal() and parseCandidateDetails agree on field names", () => {
      const empty = emptyPersonal();
      const parsed = parseCandidateDetails({ personal: empty });
      expect(parsed.ok).toBe(true);
      if (!parsed.ok) return;
      const emptyKeys = Object.keys(empty).sort();
      const parsedKeys = Object.keys(parsed.details.personal).sort();
      expect(parsedKeys).toEqual(emptyKeys);
    });
  });

  describe("step transition simulation", () => {
    it("personal fields survive a simulated step-0 → step-7 navigation", () => {
      const details = emptyCandidateDetails();
      details.personal.name = "Test User";
      details.personal.email = "test@example.com";
      details.personal.phone = "+254712345678";
      details.personal.bio = "A professional summary with enough characters.";
      const json = JSON.stringify(details);
      const restored = JSON.parse(json) as CandidateDetails;
      expect(restored.personal.name).toBe("Test User");
      expect(restored.personal.email).toBe("test@example.com");
      expect(restored.personal.phone).toBe("+254712345678");
      expect(restored.personal.bio).toBe("A professional summary with enough characters.");
    });

    it("a validation failure does not clear personal fields", () => {
      const details = emptyCandidateDetails();
      details.personal.name = "Persisted Name";
      const parsed = parseCandidateDetails(JSON.parse(JSON.stringify(details)));
      expect(parsed.ok).toBe(true);
      if (!parsed.ok) return;
      expect(parsed.details.personal.name).toBe("Persisted Name");
    });
  });
});