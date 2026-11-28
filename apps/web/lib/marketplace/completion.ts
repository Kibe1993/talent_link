import type { Profile } from "./types";

type FieldCheck = {
  label: string;
  filled: boolean;
  weight: number;
};

export function computeCompletion(profile: Profile | null): number {
  if (!profile) return 0;

  const checks: FieldCheck[] = [
    { label: "name", filled: Boolean(profile.name?.trim()), weight: 8 },
    { label: "headline", filled: Boolean(profile.headline?.trim()), weight: 6 },
    { label: "category", filled: Boolean(profile.category), weight: 8 },
    { label: "field", filled: Boolean(profile.field?.trim()), weight: 6 },
    { label: "county", filled: Boolean(profile.county?.trim()), weight: 6 },
    { label: "years", filled: profile.years > 0, weight: 4 },
    { label: "availability", filled: Boolean(profile.availability), weight: 6 },
    { label: "bio", filled: Boolean(profile.bio?.trim()), weight: 8 },
    { label: "skills", filled: profile.skills.length > 0, weight: 8 },
    { label: "phone", filled: Boolean(profile.phone?.trim()), weight: 6 },
    { label: "email", filled: Boolean(profile.email?.trim()), weight: 4 },
    { label: "photo", filled: Boolean(profile.photoFile), weight: 4 },
    { label: "resume", filled: Boolean(profile.resumeFile), weight: 6 },
    { label: "details", filled: Boolean(profile.details), weight: 6 },
    { label: "details.town", filled: Boolean(profile.details?.town?.trim()), weight: 4 },
    { label: "details.industry", filled: Boolean(profile.details?.industry?.trim()), weight: 4 },
    { label: "details.jobTitle", filled: Boolean(profile.details?.jobTitle?.trim()), weight: 4 },
    { label: "details.skills", filled: (profile.details?.skillRecords?.length ?? 0) > 0, weight: 4 },
    { label: "details.experience", filled: (profile.details?.experience?.length ?? 0) > 0, weight: 4 },
    { label: "details.education", filled: (profile.details?.education?.length ?? 0) > 0, weight: 2 },
    { label: "details.preferences", filled: Boolean(profile.details?.preferences?.employmentTypes?.length), weight: 2 },
  ];

  const totalWeight = checks.reduce((sum, c) => sum + c.weight, 0);
  const filledWeight = checks.reduce((sum, c) => sum + (c.filled ? c.weight : 0), 0);
  return Math.round((filledWeight / totalWeight) * 100);
}

export function isStale(profile: Profile | null): boolean {
  if (!profile?.lastUpdatedAt) return false;
  const lastUpdated = new Date(profile.lastUpdatedAt).getTime();
  const ninetyDaysMs = 90 * 24 * 60 * 60 * 1000;
  return Date.now() - lastUpdated > ninetyDaysMs;
}

export function daysSinceUpdate(profile: Profile | null): number | null {
  if (!profile?.lastUpdatedAt) return null;
  const lastUpdated = new Date(profile.lastUpdatedAt).getTime();
  return Math.floor((Date.now() - lastUpdated) / (24 * 60 * 60 * 1000));
}