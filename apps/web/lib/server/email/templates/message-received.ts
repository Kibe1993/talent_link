import type { EmailTemplate } from "./verification-approved";

export interface MessageReceivedContext {
  candidateName: string;
  employerName: string;
  subject: string;
}

export function messageReceivedTemplate(ctx: MessageReceivedContext): EmailTemplate {
  const name = ctx.candidateName || "there";
  return {
    subject: `New message from ${ctx.employerName}: ${ctx.subject}`,
    html: [
      `<!DOCTYPE html>`,
      `<html><body style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px;">`,
      `<h1 style="color:#12402e;font-family:Playfair Display,Georgia,serif;">New Message</h1>`,
      `<p>Hi ${escapeHtml(name)},</p>`,
      `<p><strong>${escapeHtml(ctx.employerName)}</strong> sent you a message:</p>`,
      `<p style="background:#fbf4e9;padding:12px;border-radius:8px;"><strong>${escapeHtml(ctx.subject)}</strong></p>`,
      `<p style="margin-top:24px;"><a href="${baseUrl()}/candidate/messages" style="background:#12402e;color:#fbf4e9;padding:10px 20px;border-radius:8px;text-decoration:none;">View Messages</a></p>`,
      `<p style="color:#6b7a72;font-size:14px;margin-top:32px;">— Talent Link Team</p>`,
      `</body></html>`,
    ].join("\n"),
    text: [
      `New Message`,
      ``,
      `Hi ${name},`,
      ``,
      `${ctx.employerName} sent you a message:`,
      `Subject: ${ctx.subject}`,
      ``,
      `Go to ${baseUrl()}/candidate/messages to view your messages.`,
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