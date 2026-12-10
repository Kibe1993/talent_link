export interface EmailTemplate {
  subject: string;
  html: string;
  text: string;
}

export interface VerificationApprovedContext {
  candidateName: string;
}

export function verificationApprovedTemplate(ctx: VerificationApprovedContext): EmailTemplate {
  const name = ctx.candidateName || "there";
  return {
    subject: "Your Talent Link profile is verified",
    html: [
      `<!DOCTYPE html>`,
      `<html><body style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px;">`,
      `<h1 style="color:#12402e;font-family:Playfair Display,Georgia,serif;">Profile Verified</h1>`,
      `<p>Hi ${escapeHtml(name)},</p>`,
      `<p>Your profile verification has been <strong>approved</strong>. You now have access to premium features and increased visibility to employers.</p>`,
      `<p style="margin-top:24px;"><a href="${baseUrl()}/candidate/dashboard" style="background:#12402e;color:#fbf4e9;padding:10px 20px;border-radius:8px;text-decoration:none;">Go to Dashboard</a></p>`,
      `<p style="color:#6b7a72;font-size:14px;margin-top:32px;">— Talent Link Team</p>`,
      `</body></html>`,
    ].join("\n"),
    text: [
      `Profile Verified`,
      ``,
      `Hi ${name},`,
      ``,
      `Your profile verification has been approved. You now have access to premium features and increased visibility to employers.`,
      ``,
      `Go to ${baseUrl()}/candidate/dashboard to view your dashboard.`,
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