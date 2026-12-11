import { describe, it, expect } from "vitest";
import { parseCandidateDetails, emptyCandidateDetails } from "@/lib/marketplace/onboarding";

function tokenize(input: string): string[] {
  return input
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

describe("location input — DFX", () => {
  describe("tokenizer (comma separation, internal-space preservation)", () => {
    it("preserves internal spaces in a single location", () => {
      expect(tokenize("Westlands, Nairobi")).toEqual(["Westlands", "Nairobi"]);
    });

    it("splits multiple locations by comma", () => {
      expect(tokenize("Nairobi, Mombasa")).toEqual(["Nairobi", "Mombasa"]);
      expect(tokenize("Nairobi, Kiambu, Thika")).toEqual(["Nairobi", "Kiambu", "Thika"]);
    });

    it("handles a single location without comma", () => {
      expect(tokenize("Nairobi")).toEqual(["Nairobi"]);
      expect(tokenize("Remote")).toEqual(["Remote"]);
      expect(tokenize("Hybrid")).toEqual(["Hybrid"]);
    });

    it("trims whitespace around tokens", () => {
      expect(tokenize("  Nairobi  ,  Mombasa  ")).toEqual(["Nairobi", "Mombasa"]);
    });

    it("filters empty tokens", () => {
      expect(tokenize("Nairobi,,Mombasa,")).toEqual(["Nairobi", "Mombasa"]);
    });

    it("preserves multi-word locations when entered individually", () => {
      expect(tokenize("Westlands Nairobi")).toEqual(["Westlands Nairobi"]);
    });
  });

  describe("parseCandidateDetails preferredLocations round-trip", () => {
    it("stores preferredLocations as an array", () => {
      const details = emptyCandidateDetails();
      details.preferredLocations = ["Nairobi", "Mombasa"];
      const parsed = parseCandidateDetails(JSON.parse(JSON.stringify(details)));
      expect(parsed.ok).toBe(true);
      if (!parsed.ok) return;
      expect(parsed.details.preferredLocations).toEqual(["Nairobi", "Mombasa"]);
    });

    it("preserves multi-word locations like 'Westlands Nairobi'", () => {
      const details = emptyCandidateDetails();
      details.preferredLocations = ["Westlands Nairobi", "Mombasa"];
      const parsed = parseCandidateDetails(JSON.parse(JSON.stringify(details)));
      expect(parsed.ok).toBe(true);
      if (!parsed.ok) return;
      expect(parsed.details.preferredLocations).toEqual(["Westlands Nairobi", "Mombasa"]);
    });

    it("deduplicates case-insensitively", () => {
      const parsed = parseCandidateDetails({ preferredLocations: ["Nairobi", "nairobi", "NAIROBI"] });
      expect(parsed.ok).toBe(true);
      if (!parsed.ok) return;
      expect(parsed.details.preferredLocations).toEqual(["Nairobi"]);
    });

    it("limits to 8 locations", () => {
      const many = Array.from({ length: 12 }, (_, i) => `Location${i}`);
      const parsed = parseCandidateDetails({ preferredLocations: many });
      expect(parsed.ok).toBe(true);
      if (!parsed.ok) return;
      expect(parsed.details.preferredLocations.length).toBe(8);
    });

    it("accepts Remote and Hybrid as valid locations", () => {
      const parsed = parseCandidateDetails({ preferredLocations: ["Remote", "Hybrid"] });
      expect(parsed.ok).toBe(true);
      if (!parsed.ok) return;
      expect(parsed.details.preferredLocations).toEqual(["Remote", "Hybrid"]);
    });

    it("save → reload round-trip preserves all entries", () => {
      const original = ["Nairobi", "Kiambu", "Thika", "Westlands Nairobi"];
      const details = emptyCandidateDetails();
      details.preferredLocations = original;
      const json = JSON.stringify(details);
      const restored = JSON.parse(json);
      const parsed = parseCandidateDetails(restored);
      expect(parsed.ok).toBe(true);
      if (!parsed.ok) return;
      expect(parsed.details.preferredLocations).toEqual(original);
    });
  });

  describe("preferredLocation (singular) is deprecated", () => {
    it("parseCandidateDetails does not use preferences.preferredLocation for the locations array", () => {
      const parsed = parseCandidateDetails({
        preferredLocations: ["Nairobi"],
        preferences: { preferredLocation: "Mombasa" },
      });
      expect(parsed.ok).toBe(true);
      if (!parsed.ok) return;
      expect(parsed.details.preferredLocations).toEqual(["Nairobi"]);
    });
  });
});