import type { EmailTemplate } from "./verification-approved";

export interface ApplicationReceivedContext {
  employerName: string;
  jobTitle: string;
  candidateName: string;
}

export function applicationReceivedTemplate(ctx: ApplicationReceivedContext): EmailTemplate {
  const employer = ctx.employerName || "there";
  return {
    subject: `New application for ${ctx.jobTitle}`,
    html: [
      `<!DOCTYPE html>`,
      `<html><body style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px;">`,
      `<h1 style="color:#12402e;font-family:Playfair Display,Georgia,serif;">New Application</h1>`,
      `<p>Hi ${escapeHtml(employer)},</p>`,
      `<p><strong>${escapeHtml(ctx.candidateName)}</strong> has applied to your job posting: <strong>${escapeHtml(ctx.jobTitle)}</strong>.</p>`,
      `<p style="margin-top:24px;"><a href="${baseUrl()}/employer/jobs" style="background:#12402e;color:#fbf4e9;padding:10px 20px;border-radius:8px;text-decoration:none;">View Applications</a></p>`,
      `<p style="color:#6b7a72;font-size:14px;margin-top:32px;">— Talent Link Team</p>`,
      `</body></html>`,
    ].join("\n"),
    text: [
      `New Application`,
      ``,
      `Hi ${employer},`,
      ``,
      `${ctx.candidateName} has applied to your job posting: ${ctx.jobTitle}.`,
      ``,
      `Go to ${baseUrl()}/employer/jobs to view applications.`,
      ``,
      `— Talent Link Team`,
    ].join("\n"),
  };
}

function baseUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL ?? process.env.NEXT_PUBLIC_VERCEL_URL ?? "https://talentlink.africa";
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}