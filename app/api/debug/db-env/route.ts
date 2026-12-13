import { NextResponse } from "next/server";

import { validateDatabaseUrl, getPool, type FailureCategory } from "@/lib/server/db";

type DiagnosticStatus = "ok" | FailureCategory;

interface DiagnosticReport {
  status: DiagnosticStatus;
  hostPresent: boolean;
  runtime: string;
}

function runtime(): string {
  return process.env.NEXT_RUNTIME ?? "nodejs";
}

function hostPresentFromUrl(raw: string): boolean {
  try {
    return new URL(raw).hostname.length > 0;
  } catch {
    return false;
  }
}

export async function GET(): Promise<NextResponse> {
  if (process.env.NODE_ENV === "production") {
    return new NextResponse(null, { status: 404 });
  }

  const url = (process.env.DATABASE_URL ?? process.env.SUPABASE_DATABASE_URL ?? "").trim();
  if (!url) {
    return NextResponse.json<DiagnosticReport>(
      { status: "env_missing", hostPresent: false, runtime: runtime() },
      { status: 200 },
    );
  }

  const hostPresent = hostPresentFromUrl(url);
  try {
    validateDatabaseUrl(url);
  } catch {
    return NextResponse.json<DiagnosticReport>(
      { status: "env_malformed", hostPresent, runtime: runtime() },
      { status: 200 },
    );
  }

  try {
    await getPool();
    return NextResponse.json<DiagnosticReport>(
      { status: "ok", hostPresent, runtime: runtime() },
      { status: 200 },
    );
  } catch (err) {
    const category = (err as { failureCategory?: FailureCategory }).failureCategory ?? "sql_error";
    return NextResponse.json<DiagnosticReport>(
      { status: category, hostPresent, runtime: runtime() },
      { status: 200 },
    );
  }
}