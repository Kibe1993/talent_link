import { clerkConfigured } from "@/lib/config";
import { presentProfile, toCard } from "./access";
import { marketplace } from "./store";
import { readSessionUserId } from "./session";
import type { Role, TalentQuery, Viewer } from "./types";

export async function getViewer(): Promise<Viewer | null> {
  if (clerkConfigured) {
    const { auth, currentUser } = await import("@clerk/nextjs/server");
    const { userId } = await auth();
    if (!userId) {
      return null;
    }
    const clerkUser = await currentUser();
    const email = clerkUser?.primaryEmailAddress?.emailAddress ?? clerkUser?.emailAddresses[0]?.emailAddress ?? "";
    const name = clerkUser?.fullName || clerkUser?.firstName || email;
    const metadataRole = clerkUser?.unsafeMetadata?.role;
    const role: Role = metadataRole === "employer" ? "employer" : "candidate";
    return marketplace.ensureClerk({ clerkId: userId, email, name, role });
  }

  const userId = await readSessionUserId();
  if (!userId) {
    return null;
  }
  return marketplace.viewer(userId);
}

export async function searchTalent(query: TalentQuery) {
  const profiles = await marketplace.search(query);
  return profiles.map(toCard);
}

export async function talentProfile(id: string, viewer: Viewer | null) {
  const profile = await marketplace.profile(id);
  if (!profile) {
    return null;
  }
  return presentProfile(profile, viewer);
}

export async function ownProfile(viewer: Viewer) {
  return marketplace.profileForUser(viewer.id);
}

export async function listTestimonies() {
  return marketplace.testimonies();
}

export async function listJobs() {
  return marketplace.jobs();
}
