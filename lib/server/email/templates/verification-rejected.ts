import type { EmailTemplate } from "./verification-approved";

export interface VerificationRejectedContext {
  candidateName: string;
  reason?: string;
}

export function verificationRejectedTemplate(ctx: VerificationRejectedContext): EmailTemplate {
  const name = ctx.candidateName || "there";
  const reasonText = ctx.reason ? `\n\nReason: ${ctx.reason}` : "";
  const reasonHtml = ctx.reason ? `<p><strong>Reason:</strong> ${escapeHtml(ctx.reason)}</p>` : "";
  return {
    subject: "Your Talent Link verification needs attention",
    html: [
      `<!DOCTYPE html>`,
      `<html><body style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px;">`,
      `<h1 style="color:#12402e;font-family:Playfair Display,Georgia,serif;">Verification Update</h1>`,
      `<p>Hi ${escapeHtml(name)},</p>`,
      `<p>Your profile verification has been <strong>rejected</strong>. Please review the information below and resubmit if you believe this was in error.</p>`,
      reasonHtml,
      `<p style="margin-top:24px;"><a href="${baseUrl()}/candidate/verification" style="background:#12402e;color:#fbf4e9;padding:10px 20px;border-radius:8px;text-decoration:none;">Review Verification</a></p>`,
      `<p style="color:#6b7a72;font-size:14px;margin-top:32px;">— Talent Link Team</p>`,
      `</body></html>`,
    ].join("\n"),
    text: [
      `Verification Update`,
      ``,
      `Hi ${name},`,
      ``,
      `Your profile verification has been rejected. Please review and resubmit if you believe this was in error.`,
      reasonText,
      ``,
      `Go to ${baseUrl()}/candidate/verification to review your verification.`,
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