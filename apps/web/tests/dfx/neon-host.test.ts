import { describe, it, expect } from "vitest";
import { validateDatabaseUrl } from "@/lib/server/db";

describe("neon host validation", () => {
  it("rejects -pooler host with descriptive error", () => {
    expect(() =>
      validateDatabaseUrl("postgres://user:pass@ep-cool-pooler-123.us-east-2.aws.neon.tech/db?sslmode=require"),
    ).toThrow(/-pooler/);
  });

  it("accepts direct neon host with sslmode=require", () => {
    expect(() =>
      validateDatabaseUrl("postgres://user:pass@ep-cool-direct-123.us-east-2.aws.neon.tech/db?sslmode=require"),
    ).not.toThrow();
  });

  it("rejects non-postgres scheme", () => {
    expect(() =>
      validateDatabaseUrl("mysql://user:pass@localhost/db"),
    ).toThrow(/postgres/);
  });

  it("rejects remote host without sslmode", () => {
    expect(() =>
      validateDatabaseUrl("postgres://user:pass@ep-cool-direct-123.neon.tech/db"),
    ).toThrow(/sslmode/);
  });

  it("accepts localhost without sslmode", () => {
    expect(() =>
      validateDatabaseUrl("postgres://user:pass@localhost:5432/db"),
    ).not.toThrow();
  });
});