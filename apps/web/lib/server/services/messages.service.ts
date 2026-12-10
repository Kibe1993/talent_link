import { withTransaction } from "../db";
import type { Principal } from "../auth/principal";
import { employerProfilesRepository } from "../repositories/employer-profiles.repository";
import { candidateProfilesRepository } from "../repositories/candidate-profiles.repository";
import { messagesRepository, type MessageRow, type MessageWithPartiesRow } from "../repositories/messages.repository";
import { ErrContactNotUnlocked, ErrForbidden, ErrNotFound } from "../errors";
import { log } from "../logger";
import { notificationsService } from "./notifications.service";

export interface SendMessageInput {
  candidateId: string;
  subject: string;
  body: string;
}

export const messagesService = {
  async send(userId: string, input: SendMessageInput): Promise<MessageRow> {
    const employerProfile = await employerProfilesRepository.findByUserId(userId);
    if (!employerProfile) {
      throw ErrNotFound;
    }

    const isUnlocked = await messagesRepository.checkCandidateUnlocked(
      employerProfile.id,
      input.candidateId,
    );
    if (!isUnlocked) {
      throw ErrContactNotUnlocked;
    }

    const message = await withTransaction(async (tx) => {
      return messagesRepository.insert(tx, {
        employerId: employerProfile.id,
        candidateId: input.candidateId,
        senderRole: "employer",
        subject: input.subject,
        body: input.body,
      });
    });

    try {
      const candidateProfile = await candidateProfilesRepository.findById(input.candidateId);
      if (candidateProfile) {
        await notificationsService.notify({
          recipientId: candidateProfile.user_id,
          type: "message_received",
          title: `New message: ${input.subject}`,
          body: input.body.slice(0, 200),
          entityType: "message",
          entityId: message.id,
          emailContext: {
            candidateName: candidateProfile.name,
            employerName: employerProfile.organization,
            subject: input.subject,
          },
        });
      }
    } catch (err) {
      log.warn("notification.message_wiring_failed", {
        messageId: message.id,
        err: err instanceof Error ? err.message : String(err),
      });
    }

    return message;
  },

  async list(principal: Principal, unreadOnly: boolean = false): Promise<MessageWithPartiesRow[]> {
    if (principal.roles.includes("candidate")) {
      return messagesRepository.listForCandidate(principal.userId, unreadOnly);
    }
    if (principal.roles.includes("employer")) {
      const employerProfile = await employerProfilesRepository.findByUserId(principal.userId);
      if (!employerProfile) {
        throw ErrNotFound;
      }
      return messagesRepository.listForEmployer(employerProfile.id, unreadOnly);
    }
    return [];
  },

  async getUnreadCount(principal: Principal): Promise<number> {
    if (principal.roles.includes("candidate")) {
      return messagesRepository.countUnreadForCandidate(principal.userId);
    }
    if (principal.roles.includes("employer")) {
      const employerProfile = await employerProfilesRepository.findByUserId(principal.userId);
      if (!employerProfile) {
        throw ErrNotFound;
      }
      return messagesRepository.countUnreadForEmployer(employerProfile.id);
    }
    return 0;
  },

  async markAsRead(messageId: string, readerUserId: string): Promise<void> {
    const message = await messagesRepository.getById(messageId);
    if (!message) {
      throw ErrNotFound;
    }

    const employerProfile = await employerProfilesRepository.findByUserId(readerUserId);
    const isEmployerOwner = employerProfile?.id === message.employer_id;
    const isCandidateOwner = readerUserId === message.candidate_id;

    if (!isEmployerOwner && !isCandidateOwner) {
      throw ErrForbidden;
    }

    await withTransaction(async (tx) => {
      await messagesRepository.markRead(tx, messageId);
    });
  },
};