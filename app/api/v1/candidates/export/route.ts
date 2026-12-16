import { NextRequest } from "next/server";
import { requireRole } from "@/lib/server/auth/require-role";
import { toProblem } from "@/lib/server/errors";
import { rateLimit } from "@/lib/server/rate-limit";
import { log } from "@/lib/server/logger";
import { candidateProfilesRepository } from "@/lib/server/repositories/candidate-profiles.repository";
import { applicationsRepository } from "@/lib/server/repositories/applications.repository";
import type { CandidateExportPayload } from "@/lib/candidate-settings/types";

export const dynamic = "force-dynamic";

function csvEscape(value: string): string {
  if (value.includes(",") || value.includes('"') || value.includes("\n")) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function toCsv(payload: CandidateExportPayload): string {
  const lines: string[] = [];
  lines.push(`# Candidate Data Export`);
  lines.push(`# Generated: ${payload.generated_at}`);
  if (payload.profile) {
    lines.push(`# Name: ${payload.profile.name}`);
    lines.push(`# Headline: ${payload.profile.headline}`);
    lines.push(`# Email: ${payload.profile.email}`);
    lines.push(`# Phone: ${payload.profile.phone}`);
    lines.push(`# Status: ${payload.profile.profile_status}`);
    lines.push(`# Completion: ${payload.profile.profile_completion}%`);
  }
  lines.push("");
  lines.push("job_title,employer_organization,status,created_at");
  for (const app of payload.applications) {
    lines.push(
      [
        csvEscape(app.job_title ?? ""),
        csvEscape(app.employer_organization ?? ""),
        csvEscape(app.status),
        csvEscape(app.created_at),
      ].join(","),
    );
  }
  return lines.join("\n");
}

export async function GET(request: NextRequest) {
  try {
    const principal = await requireRole("candidate");

    const limited = await rateLimit(`candidateExport:${principal.userId}`, 5, 60_000);
    if (!limited.allowed) {
      log.warn("candidate.settings.export.rate_limited", { userId: principal.userId });
      return new Response(
        JSON.stringify({ error: "rate_limited", retryAfter: limited.retryAfter }),
        { status: 429, headers: { "Content-Type": "application/json" } },
      );
    }

    const profile = await candidateProfilesRepository.findByUserId(principal.userId);

    const documents = profile
      ? await candidateProfilesRepository.listDocuments(profile.id)
      : [];
    const videos = profile
      ? await candidateProfilesRepository.listVideos(profile.id)
      : [];
    const applications = profile
      ? await applicationsRepository.listForCandidate(profile.id)
      : [];

    const payload: CandidateExportPayload = {
      profile: profile
        ? {
            name: profile.name,
            headline: profile.headline,
            bio: profile.bio,
            phone: profile.phone,
            email: profile.email,
            field: profile.field,
            qualification: profile.qualification,
            years: profile.years,
            availability: profile.availability,
            rate_label: profile.rate_label,
            skills: profile.skills,
            profile_status: profile.profile_status,
            visibility: profile.visibility,
            verification_status: profile.verification_status,
            profile_completion: profile.profile_completion,
            last_updated_at: profile.last_updated_at.toISOString(),
            created_at: profile.created_at.toISOString(),
          }
        : null,
      documents: documents.map((d) => ({
        kind: d.kind,
        original_filename: d.original_filename,
        mime_type: d.mime_type,
        size_bytes: d.size_bytes,
        created_at: d.created_at.toISOString(),
      })),
      videos: videos.map((v) => ({
        kind: v.kind,
        language: v.language,
        duration_seconds: v.duration_seconds,
        size_bytes: v.size_bytes,
        created_at: v.created_at.toISOString(),
      })),
      applications: applications.map((a) => ({
        job_title: a.job_title,
        employer_organization: a.employer_organization,
        status: a.status,
        created_at: a.created_at.toISOString(),
      })),
      generated_at: new Date().toISOString(),
    };

    const format = new URL(request.url).searchParams.get("format") ?? "json";
    const dateStr = new Date().toISOString().slice(0, 10);

    if (format === "csv") {
      const body = toCsv(payload);
      return new Response(body, {
        status: 200,
        headers: {
          "Content-Type": "text/csv",
          "Content-Disposition": `attachment; filename="candidate-export-${principal.userId}-${dateStr}.csv"`,
        },
      });
    }

    const body = JSON.stringify(payload, null, 2);
    return new Response(body, {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="candidate-export-${principal.userId}-${dateStr}.json"`,
      },
    });
  } catch (err) {

    log.warn("candidate.settings.export.failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return toProblem(err);
  }
}