import type { EmailTemplate } from "./verification-approved";

export interface ApplicationConfirmationContext {
  candidateName: string;
  jobTitle: string;
  employerName: string;
  applicationReference: string;
  submittedAt: string;
}

export function applicationConfirmationTemplate(ctx: ApplicationConfirmationContext): EmailTemplate {
  const candidate = ctx.candidateName || "there";
  const submissionDate = formatDate(ctx.submittedAt);
  return {
    subject: `Application submitted: ${ctx.jobTitle}`,
    html: [
      `<!DOCTYPE html>`,
      `<html><body style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px;">`,
      `<h1 style="color:#12402e;font-family:Playfair Display,Georgia,serif;">Application Received</h1>`,
      `<p>Hi ${escapeHtml(candidate)},</p>`,
      `<p>We have received your application for <strong>${escapeHtml(ctx.jobTitle)}</strong> at <strong>${escapeHtml(ctx.employerName)}</strong>.</p>`,
      `<p style="margin-top:16px;"><strong>Application Reference:</strong> ${escapeHtml(ctx.applicationReference)}</p>`,
      `<p><strong>Submitted:</strong> ${escapeHtml(submissionDate)}</p>`,
      `<p style="margin-top:24px;">The employer will review your application and respond through Talent Link. You can track the status of your application at any time.</p>`,
      `<p style="margin-top:24px;"><a href="${baseUrl()}/candidate/dashboard" style="background:#12402e;color:#fbf4e9;padding:10px 20px;border-radius:8px;text-decoration:none;">View My Applications</a></p>`,
      `<p style="color:#6b7a72;font-size:14px;margin-top:32px;">— Talent Link Team</p>`,
      `</body></html>`,
    ].join("\n"),
    text: [
      `Application Received`,
      ``,
      `Hi ${candidate},`,
      ``,
      `We have received your application for ${ctx.jobTitle} at ${ctx.employerName}.`,
      ``,
      `Application Reference: ${ctx.applicationReference}`,
      `Submitted: ${submissionDate}`,
      ``,
      `The employer will review your application and respond through Talent Link.`,
      `Go to ${baseUrl()}/candidate/dashboard to track your applications.`,
      ``,
      `— Talent Link Team`,
    ].join("\n"),
  };
}

function baseUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL ?? process.env.NEXT_PUBLIC_VERCEL_URL ?? "https://talentlink.africa";
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString("en-KE", { day: "numeric", month: "long", year: "numeric" });
  } catch {
    return iso;
  }
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}