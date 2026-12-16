import { describe, it, expect } from "vitest";
import { validateDatabaseUrl } from "@/lib/server/db";

describe("supabase host validation", () => {
  it("accepts a Supabase pooler host with sslmode=require", () => {
    expect(() =>
      validateDatabaseUrl("postgres://postgres.abcdefghijklmno:password@aws-0-us-east-1.pooler.supabase.com:6543/postgres?sslmode=require"),
    ).not.toThrow();
  });

  it("accepts a Supabase direct host with sslmode=require", () => {
    expect(() =>
      validateDatabaseUrl("postgres://postgres.abcdefghijklmno:password@db.abcdefghijklmno.supabase.co:5432/postgres?sslmode=require"),
    ).not.toThrow();
  });

  it("does not reject a host containing -pooler (regression guard)", () => {
    expect(() =>
      validateDatabaseUrl("postgres://user:pass@aws-0-us-east-1.pooler.supabase.com:6543/postgres?sslmode=require"),
    ).not.toThrow();
  });

  it("rejects non-postgres scheme", () => {
    expect(() =>
      validateDatabaseUrl("mysql://user:pass@localhost/db"),
    ).toThrow(/postgres/);
  });

  it("rejects remote host without sslmode", () => {
    expect(() =>
      validateDatabaseUrl("postgres://user:pass@db.abcdefghijklmno.supabase.co:5432/postgres"),
    ).toThrow(/sslmode/);
  });

  it("accepts localhost without sslmode", () => {
    expect(() =>
      validateDatabaseUrl("postgres://user:pass@localhost:5432/db"),
    ).not.toThrow();
  });

  it("accepts verify-ca sslmode", () => {
    expect(() =>
      validateDatabaseUrl("postgres://user:pass@db.abcdefghijklmno.supabase.co:5432/postgres?sslmode=verify-ca"),
    ).not.toThrow();
  });

  it("accepts verify-full sslmode", () => {
    expect(() =>
      validateDatabaseUrl("postgres://user:pass@db.abcdefghijklmno.supabase.co:5432/postgres?sslmode=verify-full"),
    ).not.toThrow();
  });

  it("rejects sslmode=disable on a remote host", () => {
    expect(() =>
      validateDatabaseUrl("postgres://user:pass@db.abcdefghijklmno.supabase.co:5432/postgres?sslmode=disable"),
    ).toThrow(/sslmode/);
  });
});