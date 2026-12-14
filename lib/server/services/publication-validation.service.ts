import { candidateProfilesRepository } from "../repositories/candidate-profiles.repository";
import { ErrNotFound } from "../errors";

export type PublicationValidationResult =
  | { ok: true }
  | { ok: false; code: "video_required" | "field_required"; missing?: string[] };

export const publicationValidationService = {
  async validate(candidateProfileId: string): Promise<PublicationValidationResult> {
    const profile = await candidateProfilesRepository.findById(candidateProfileId);
    if (!profile) {
      throw ErrNotFound;
    }

    const videos = await candidateProfilesRepository.listVideos(candidateProfileId);
    if (videos.length < 1) {
      return { ok: false, code: "video_required" };
    }

    const missing: string[] = [];
    if (!profile.name || profile.name.trim().length < 2) missing.push("name");
    if (!profile.headline || profile.headline.trim().length < 2) missing.push("headline");
    if (!profile.bio || profile.bio.trim().length < 20) missing.push("bio");
    if (!profile.phone || profile.phone.replace(/\D/g, "").length < 9) missing.push("phone");
    if (!profile.skills || profile.skills.length === 0) missing.push("skills");

    if (missing.length > 0) {
      return { ok: false, code: "field_required", missing };
    }

    return { ok: true };
  },
};