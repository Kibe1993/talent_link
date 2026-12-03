import type { Profile, TalentCardData, TalentProfileView, Viewer } from "./types";

export function canRevealPrivate(viewer: Viewer | null, ownerId: string) {
  if (!viewer) {
    return false;
  }
  if (viewer.id === ownerId) {
    return true;
  }
  if (viewer.isAdmin) {
    return true;
  }
  return viewer.role === "employer" && viewer.memberships.includes("employer") && viewer.subscribed;
}

export function toCard(profile: Profile): TalentCardData {
  return {
    id: profile.id,
    name: profile.name,
    headline: profile.headline,
    category: profile.category,
    field: profile.field,
    qualification: profile.qualification,
    county: profile.county,
    rateLabel: profile.rateLabel,
    years: profile.years,
    availability: profile.availability,
    skills: profile.skills,
    photoUrl: profile.photoFile ? `/media/photos/${profile.id}` : null,
  };
}

export function presentProfile(profile: Profile, viewer: Viewer | null): TalentProfileView {
  const reveal = canRevealPrivate(viewer, profile.userId);
  return {
    ...toCard(profile),
    bio: reveal ? profile.bio : null,
    phone: reveal ? profile.phone : null,
    email: reveal ? profile.email : null,
    resumeUrl: reveal && profile.resumeFile ? `/media/resumes/${profile.id}` : null,
    hasResume: Boolean(profile.resumeFile),
    locked: !reveal,
    owned: viewer?.id === profile.userId,
  };
}
