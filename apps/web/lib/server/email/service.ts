import { emailProvider, type SendResult, type EmailPayload } from "./provider";
import { usersRepository } from "../repositories/users.repository";
import { log } from "../logger";
import type { EmailTemplate } from "./templates/verification-approved";
import { verificationApprovedTemplate } from "./templates/verification-approved";
import { verificationRejectedTemplate } from "./templates/verification-rejected";
import { applicationReceivedTemplate } from "./templates/application-received";
import { applicationConfirmationTemplate } from "./templates/application-confirmation";
import { messageReceivedTemplate } from "./templates/message-received";
import type { NotificationEventType } from "../services/notifications.service";

export type { EmailTemplate, SendResult, EmailPayload };

function fromAddress(): string {
  return process.env.EMAIL_FROM_ADDRESS ?? "Talent Link <noreply@talentlink.africa>";
}

function buildTemplate(type: NotificationEventType, ctx: Record<string, unknown>): EmailTemplate | null {
  switch (type) {
    case "verification_approved":
      return verificationApprovedTemplate({
        candidateName: String(ctx.candidateName ?? ""),
      });
    case "verification_rejected":
      return verificationRejectedTemplate({
        candidateName: String(ctx.candidateName ?? ""),
        reason: ctx.reason ? String(ctx.reason) : undefined,
      });
    case "application_submitted":
      return applicationReceivedTemplate({
        employerName: String(ctx.employerName ?? ""),
        jobTitle: String(ctx.jobTitle ?? ""),
        candidateName: String(ctx.candidateName ?? ""),
      });
    case "application_confirmation":
      return applicationConfirmationTemplate({
        candidateName: String(ctx.candidateName ?? ""),
        jobTitle: String(ctx.jobTitle ?? ""),
        employerName: String(ctx.employerName ?? ""),
        applicationReference: String(ctx.applicationReference ?? ""),
        submittedAt: String(ctx.submittedAt ?? ""),
      });
    case "message_received":
      return messageReceivedTemplate({
        candidateName: String(ctx.candidateName ?? ""),
        employerName: String(ctx.employerName ?? ""),
        subject: String(ctx.subject ?? ""),
      });
    default:
      return null;
  }
}

export const emailService = {
  async sendEmail(template: EmailTemplate, to: string): Promise<SendResult> {
    if (!to) {
      return { ok: false, error: "missing recipient email" };
    }

    const payload: EmailPayload = {
      from: fromAddress(),
      to,
      subject: template.subject,
      html: template.html,
      text: template.text,
    };

    try {
      const result = await emailProvider.send(payload);
      if (!result.ok) {
        log.warn("email.send_failed", { to, error: result.error });
      } else {
        log.info("email.sent", { to, subject: template.subject, id: result.id });
      }
      return result;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      log.warn("email.send_failed", { to, error: message });
      return { ok: false, error: message };
    }
  },

  async sendForNotification(
    type: NotificationEventType,
    recipientId: string,
    context?: Record<string, unknown>,
  ): Promise<void> {
    try {
      const user = await usersRepository.findById(recipientId);
      if (!user || !user.email) {
        log.warn("email.recipient_unresolvable", { recipientId, type });
        return;
      }

      const template = buildTemplate(type, context ?? {});
      if (!template) {
        return;
      }

      await emailService.sendEmail(template, user.email);
    } catch (err) {
      log.warn("email.send_for_notification_failed", {
        type,
        recipientId,
        err: err instanceof Error ? err.message : String(err),
      });
    }
  },
};