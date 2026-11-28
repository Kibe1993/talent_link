import { describe, expect, it } from "vitest";
import { readProblem } from "./api";
import { t } from "./messages";

describe("messages", () => {
  it("reads a nested English string", () => {
    expect(t("meta.title")).toBe("Talent Link | Find talent. Create opportunity.");
  });

  it("returns the key when the string is missing", () => {
    expect(t("missing.key")).toBe("missing.key");
  });
});

describe("readProblem", () => {
  it("reads an API problem response", async () => {
    const response = new Response(
      JSON.stringify({
        type: "about:blank",
        title: "Forbidden",
        status: 403,
        detail: "This action requires an administrator.",
        code: "forbidden",
      }),
      { status: 403, headers: { "Content-Type": "application/problem+json" } },
    );
    const problem = await readProblem(response);
    expect(problem?.code).toBe("forbidden");
  });

  it("returns null for a non-problem body", async () => {
    const response = new Response("nope", { status: 500 });
    expect(await readProblem(response)).toBeNull();
  });
});
