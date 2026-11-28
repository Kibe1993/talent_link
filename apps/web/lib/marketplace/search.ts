import type { Profile, TalentQuery } from "./types";

export function filterProfiles(profiles: Profile[], query: TalentQuery) {
  const tokens = (query.q ?? "")
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  return profiles
    .filter((profile) => {
      if (!profile.visible) {
        return false;
      }
      if (query.availability && profile.availability !== query.availability) {
        return false;
      }
      if (query.category && profile.category !== query.category) {
        return false;
      }
      if (query.field && profile.field !== query.field) {
        return false;
      }
      if (query.qualification && profile.qualification !== query.qualification) {
        return false;
      }
      if (query.county && profile.county !== query.county) {
        return false;
      }
      if (tokens.length === 0) {
        return true;
      }
      const haystack = [
        profile.name,
        profile.headline,
        profile.field,
        profile.qualification,
        profile.county,
        profile.skills.join(" "),
      ]
        .join(" ")
        .toLowerCase();
      return tokens.every((token) => haystack.includes(token));
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}
