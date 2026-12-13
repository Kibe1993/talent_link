import { eventsRepository } from "../repositories/events.repository";
import { employerProfilesRepository } from "../repositories/employer-profiles.repository";
import { ErrNotFound } from "../errors";


const EVENT_TIMEOUT_MS = 2000;

function timeout(ms: number): Promise<never> {
  return new Promise((_, reject) => {
    setTimeout(() => reject(new Error("timeout")), ms);
  });
}

export const eventsService = {
  async recordProfileView(candidateId: string, viewerId: string | null, viewerRole: string): Promise<void> {
    try {
      await Promise.race([
        eventsRepository.insertProfileView(null, candidateId, viewerId, viewerRole),
        timeout(EVENT_TIMEOUT_MS),
      ]);
    } catch {
      // Silent drop on timeout or error (business rule 20)
    }
  },

  async recordSearch(userId: string, query: string, filters: Record<string, unknown>, resultCount: number): Promise<void> {
    const employerProfile = await employerProfilesRepository.findByUserId(userId);
    if (!employerProfile) {
      throw ErrNotFound;
    }

    try {
      await Promise.race([
        eventsRepository.insertSearchEvent(null, employerProfile.id, query, filters, resultCount),
        timeout(EVENT_TIMEOUT_MS),
      ]);
    } catch {
      // Silent drop on timeout or error
    }
  },
};