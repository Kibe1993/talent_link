import { describe, expect, it } from "vitest";
import { safeParseJson } from "@/lib/marketplace/safe-json";

describe("safeParseJson", () => {
  describe("valid JSON", () => {
    it("parses a JSON object", () => {
      const result = safeParseJson('{"name":"Alice","age":30}');
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value).toEqual({ name: "Alice", age: 30 });
      }
    });

    it("parses a JSON array", () => {
      const result = safeParseJson("[1,2,3]");
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value).toEqual([1, 2, 3]);
      }
    });

    it("parses a JSON string", () => {
      const result = safeParseJson('"hello"');
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value).toBe("hello");
      }
    });

    it("parses a JSON number", () => {
      const result = safeParseJson("42");
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value).toBe(42);
      }
    });

    it("parses null", () => {
      const result = safeParseJson("null");
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value).toBeNull();
      }
    });

    it("parses with typed generic", () => {
      const result = safeParseJson<{ x: number }>('{"x":1}');
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.x).toBe(1);
      }
    });
  });

  describe("invalid JSON", () => {
    it("returns error for malformed object", () => {
      const result = safeParseJson('{"name":}');
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toBe("The submitted data was malformed. Please refresh and try again.");
      }
    });

    it("returns error for trailing comma", () => {
      const result = safeParseJson('{"a":1,}');
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(typeof result.error).toBe("string");
      }
    });

    it("returns error for unclosed bracket", () => {
      const result = safeParseJson("[1,2,3");
      expect(result.ok).toBe(false);
    });

    it("returns error for empty string", () => {
      const result = safeParseJson("");
      expect(result.ok).toBe(false);
    });

    it("returns error for plain text", () => {
      const result = safeParseJson("not json at all");
      expect(result.ok).toBe(false);
    });

    it("returns error for undefined-like input", () => {
      const result = safeParseJson("undefined");
      expect(result.ok).toBe(false);
    });
  });
});