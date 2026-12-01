import { withTransaction } from "../db";
import type { Principal } from "../auth/principal";
import { employerProfilesRepository } from "../repositories/employer-profiles.repository";
import { messagesRepository, type MessageRow, type MessageWithPartiesRow } from "../repositories/messages.repository";
import { ErrContactNotUnlocked, ErrForbidden, ErrNotFound } from "../errors";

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

    return withTransaction(async (tx) => {
      return messagesRepository.insert(tx, {
        employerId: employerProfile.id,
        candidateId: input.candidateId,
        senderRole: "employer",
        subject: input.subject,
        body: input.body,
      });
    });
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