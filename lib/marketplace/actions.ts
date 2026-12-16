"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { counties, fieldBelongs, fieldsFor, isCategory, qualifications, rateLabels } from "./catalog";
import { t } from "@/lib/messages";
import { eventsService } from "@/lib/server/services/events.service";
import { messagesService } from "@/lib/server/services/messages.service";
import { DomainError, ErrNoActiveEntitlement, ErrEntitlementExpired, ErrEntitlementExhausted } from "@/lib/server/errors";
import { isPlan, isProvider, normalizeKenyaPhone, providerMode } from "./payments";
import { clearSession, setSession } from "./session";
import { dashboardPath, isAccount } from "./accounts";
import { availabilities, employmentTypes } from "./types";
import { marketplace } from "./store";
import { emptyCandidateDetails, parseCandidateDetails, parseEmployerDetails } from "./onboarding";
import { safeParseJson } from "./safe-json";
import { log } from "@/lib/server/logger";
import { employerProfilesRepository } from "@/lib/server/repositories/employer-profiles.repository";
import { candidateProfilesRepository } from "@/lib/server/repositories/candidate-profiles.repository";
import { usersRepository, type UserRow } from "@/lib/server/repositories/users.repository";
import { userRolesRepository } from "@/lib/server/repositories/user-roles.repository";
import { verificationsRepository } from "@/lib/server/repositories/verifications.repository";
import { validateFile } from "@/lib/server/uploads";
import { uploadMedia } from "@/lib/server/media/media-upload.service";
import { uploadFile, deleteFile, bucketForDocumentKind, type BucketName } from "@/lib/server/storage";
import { applicationsService } from "@/lib/server/services/applications.service";
import { entitlementsService } from "@/lib/server/services/entitlements.service";
import { registrationPaymentsService } from "@/lib/server/services/registration-payments.service";
import { candidateVideosService } from "@/lib/server/services/candidate-videos.service";
import { applicationStructuredDataSchema, type ApplicationStructuredData } from "@/lib/server/validations/application.schema";
import { extract as extractResume } from "@/lib/server/resume/resume-parser";
import { syncRoleMetadataBestEffort, syncVerificationMetadataBestEffort, getClerkBackend } from "@/lib/server/clerk";
import { clerkConfigured } from "@/lib/config";
import { rateLimit } from "@/lib/server/rate-limit";
import type { CandidateDetails, ProfileInput, Role } from "./types";
import {
  readNotificationPreferences,
  isValidNotificationCategory,
  type NotificationCategory,
  type NotificationPreferences,
} from "@/lib/candidate-settings/types";

export type ActionState = { error: string };

function text(formData: FormData, key: string) {
  return String(formData.get(key) ?? "");
}

function parseSkills(raw: string): string[] {
  return raw.split(",").map((s) => s.trim()).filter(Boolean);
}

export async function resolveExistingIdentity(
  clerkUserId: string,
): Promise<{ ok: true; user: UserRow } | { ok: false; code: "identity_not_synchronized" }> {
  const user = await usersRepository.findByClerkId(clerkUserId);
  if (!user || user.status === "deleted") {
    return { ok: false, code: "identity_not_synchronized" };
  }
  return { ok: true, user };
}

export async function requireRole(
  userId: string,
  expected: "candidate" | "employer",
): Promise<{ ok: true } | { ok: false; code: "role_mismatch"; roles: string[] }> {
  const roles = await userRolesRepository.findByUserId(userId);
  if (roles.includes(expected)) {
    return { ok: true };
  }
  return { ok: false, code: "role_mismatch", roles };
}

type PersistResult = { ok: true; profileId?: string } | { ok: false; error: string };

export async function persistCandidateToSupabase(
  userId: string,
  data: {
    name: string;
    headline: string;
    field: string;
    qualification: string;
    years: string;
    availability: string;
    rateLabel: string;
    bio: string;
    skills: string;
    phone: string;
    email: string;
    visible: boolean;
    details?: Record<string, unknown> | null;
    profileStatus?: string;
  },
): Promise<PersistResult> {
  if (!clerkConfigured) {
    return { ok: false, error: "Clerk is not configured — cannot resolve identity." };
  }
  const { auth } = await import("@clerk/nextjs/server");
  const { userId: clerkUserId } = await auth();
  if (!clerkUserId) {
    return { ok: false, error: t("profile.signIn") };
  }
  const identity = await resolveExistingIdentity(clerkUserId);
  if (!identity.ok) {
    log.warn("registration.identity.missing", { clerkUserId });
    return { ok: false, error: "Your account is not yet synchronized. Please try again in a moment." };
  }
  log.info("registration.identity.resolved", { clerkUserId, internalUserId: identity.user.id });
  const roleCheck = await requireRole(identity.user.id, "candidate");
  if (!roleCheck.ok) {
    log.warn("registration.role.mismatch", { clerkUserId, internalUserId: identity.user.id, expected: "candidate", actual: roleCheck.roles });
    return { ok: false, error: "This action is for candidates only." };
  }
  log.info("registration.role.verified", { clerkUserId, internalUserId: identity.user.id, role: "candidate" });
  const supabaseUserId = identity.user.id;
  try {
    const { withTransaction } = await import("@/lib/server/db");
    const profileRow = await withTransaction(async (tx) => {
      const profile = await candidateProfilesRepository.upsert(tx, {
        userId: supabaseUserId,
        countyId: null,
        industryId: null,
        occupationId: null,
        name: data.name,
        headline: data.headline,
        field: data.field,
        qualification: data.qualification,
        years: Number.parseInt(data.years, 10) || 0,
        availability: data.availability || "full-time",
        rateLabel: data.rateLabel,
        bio: data.bio,
        skills: parseSkills(data.skills),
        phone: data.phone,
        email: data.email,
        profileStatus: data.profileStatus ?? "draft",
        visibility: data.profileStatus === "published" ? (data.visible ? "visible" : "hidden") : "hidden",
        details: data.details ?? null,
      });
      if (profile) {
        const existingPending = await verificationsRepository.findPendingForCandidate(profile.id);
        if (!existingPending) {
          await verificationsRepository.create(tx, profile.id, null, null);
        }
      }
      return profile;
    });
    return { ok: true, profileId: profileRow?.id };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    log.error("supabase.candidate.upsert_failed", {
      userId,
      supabaseUserId,
      err: msg,
      stack: err instanceof Error ? err.stack : undefined,
    });
    return { ok: false, error: `Failed to save candidate profile to Supabase: ${msg}` };
  }
}

export async function persistEmployerToSupabase(
  viewerId: string,
  viewerEmail: string,
  data: {
    organization: string;
    about: string;
    contactName: string;
    contactTitle: string;
    contactPhone: string;
    businessLocation: string;
    website: string;
    details: Record<string, unknown>;
  },
): Promise<PersistResult> {
  if (!clerkConfigured) {
    return { ok: false, error: "Clerk is not configured — cannot resolve identity." };
  }
  const { auth } = await import("@clerk/nextjs/server");
  const { userId: clerkUserId } = await auth();
  if (!clerkUserId) {
    return { ok: false, error: t("profile.signIn") };
  }
  const identity = await resolveExistingIdentity(clerkUserId);
  if (!identity.ok) {
    log.warn("registration.identity.missing", { clerkUserId });
    return { ok: false, error: "Your account is not yet synchronized. Please try again in a moment." };
  }
  log.info("registration.identity.resolved", { clerkUserId, internalUserId: identity.user.id });
  const roleCheck = await requireRole(identity.user.id, "employer");
  if (!roleCheck.ok) {
    log.warn("registration.role.mismatch", { clerkUserId, internalUserId: identity.user.id, expected: "employer", actual: roleCheck.roles });
    return { ok: false, error: "This action is for employers only." };
  }
  log.info("registration.role.verified", { clerkUserId, internalUserId: identity.user.id, role: "employer" });
  const supabaseUserId = identity.user.id;
  try {
    const { withTransaction } = await import("@/lib/server/db");
    const profileRow = await withTransaction(async (tx) => {
      const profile = await employerProfilesRepository.upsert(tx, {
        userId: supabaseUserId,
        countyId: null,
        industryId: null,
        organization: data.organization,
        about: data.about,
        businessEmail: viewerEmail,
        contactName: data.contactName,
        contactTitle: data.contactTitle,
        contactPhone: data.contactPhone,
        businessLocation: data.businessLocation,
        website: data.website,
        details: data.details,
        accountStatus: "pending",
      });

      const existingPending = await verificationsRepository.findPendingForEmployer(profile.id);
      if (!existingPending) {
        await verificationsRepository.createForEmployer(tx, profile.id);
      }
      return profile;
    });

    log.info("employer.verification.created", { employerId: profileRow.id, userId: supabaseUserId });

    if (clerkConfigured) {
      try {
        const { auth } = await import("@clerk/nextjs/server");
        const { userId: clerkUserId } = await auth();
        if (clerkUserId) await syncVerificationMetadataBestEffort(clerkUserId, "pending");
      } catch (err) {
        log.warn("clerk.verification.metadata.sync_failed", { role: "employer", err: String(err) });
      }
    }
    return { ok: true, profileId: profileRow.id };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    log.error("supabase.employer.upsert_failed", {
      viewerId,
      supabaseUserId,
      err: msg,
      stack: err instanceof Error ? err.stack : undefined,
    });
    return { ok: false, error: `Failed to save employer profile to Supabase: ${msg}` };
  }
}

type VerifiedEmployerGuard =
  | { ok: true; profile: import("@/lib/server/repositories/employer-profiles.repository").EmployerProfileRow }
  | { ok: false; code: "verification_pending" | "forbidden" };

async function requireVerifiedEmployer(viewerId: string): Promise<VerifiedEmployerGuard> {
  const profile = await employerProfilesRepository.findByUserId(viewerId);
  if (!profile) {
    return { ok: false, code: "forbidden" };
  }
  if (profile.account_status !== "active") {
    return { ok: false, code: "verification_pending" };
  }
  const approved = await verificationsRepository.findApprovedForEmployer(profile.id);
  if (!approved) {
    return { ok: false, code: "verification_pending" };
  }
  return { ok: true, profile };
}

async function getClientIp(): Promise<string> {
  const headerList = await headers();
  const forwarded = headerList.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }
  return headerList.get("x-real-ip") ?? "unknown";
}

async function checkRateLimit(
  actionType: string,
  limit: number,
  extraKey?: string,
): Promise<ActionState | null> {
  const ip = await getClientIp();
  const key = extraKey ? `${actionType}:${ip}:${extraKey}` : `${actionType}:${ip}`;
  const result = await rateLimit(key, limit);
  if (!result.allowed) {
    return { error: t("rateLimit.exceeded") };
  }
  return null;
}

function filePart(value: FormDataEntryValue | null) {
  if (!value || typeof value === "string" || value.size === 0) {
    return null;
  }
  return value;
}

export async function signIn(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const email = text(formData, "email");
  const limited = await checkRateLimit("signIn", 10, email);
  if (limited) return limited;
  const accountValue = text(formData, "account");
  if (!isAccount(accountValue)) {
    return { error: t("auth.invalid") };
  }
  const user = await marketplace.login(email, text(formData, "password"));
  if (!user) {
    return { error: t("auth.badCredentials") };
  }
  await setSession(user.id);
  const resolved = await marketplace.resolveAccount(user.id, accountValue);
  if (!resolved.ok) {
    redirect(`/sign-in/${accountValue}?missing=1`);
  }
  redirect(dashboardPath(accountValue));
}

export async function register(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const email = text(formData, "email").trim();
  const limited = await checkRateLimit("register", 30, email);
  if (limited) return limited;
  const roleValue = text(formData, "role");
  const role: Role | null = roleValue === "employer" || roleValue === "candidate" ? roleValue : null;
  const name = text(formData, "name").trim();
  const password = text(formData, "password");
  if (!role || name.length < 2 || password.length < 8 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: t("auth.invalid") };
  }
  const created = await marketplace.register({ name, email, password, role });
  if (!created.ok) {
    return { error: t("auth.emailTaken") };
  }
  await setSession(created.user.id);
  redirect(dashboardPath(role));
}

export async function activateAccount(formData: FormData) {
  const accountValue = text(formData, "account");
  if (!isAccount(accountValue)) {
    redirect("/");
  }
  const { getOptionalViewer } = await import("./queries");
  const viewer = await getOptionalViewer();
  if (!viewer) {
    redirect(`/sign-in/${accountValue}`);
  }
  const activated = await marketplace.activateMembership(viewer.id, accountValue);
  if (!activated.ok) {
    redirect(`/get-started/${accountValue}?error=1`);
  }
  redirect(dashboardPath(accountValue));
}

export async function resolveAccount(formData: FormData) {
  const accountValue = text(formData, "account");
  if (!isAccount(accountValue)) {
    redirect("/");
  }
  const { getOptionalViewer } = await import("./queries");
  const viewer = await getOptionalViewer();
  if (!viewer) {
    redirect(`/sign-in/${accountValue}`);
  }
  const resolved = await marketplace.resolveAccount(viewer.id, accountValue);
  if (!resolved.ok) {
    redirect(`/sign-in/${accountValue}?missing=1`);
  }
  if (clerkConfigured) {
    try {
      const { auth } = await import("@clerk/nextjs/server");
      const { userId } = await auth();
      if (userId) await syncRoleMetadataBestEffort(userId, accountValue);
    } catch (err) {
      log.warn("role.metadata.sync_failed", { role: accountValue, err: String(err) });
    }
  }
  redirect(dashboardPath(accountValue));
}

export async function signOut() {
  await clearSession();
  redirect("/");
}

export async function deleteAccount(): Promise<ActionState> {
  const limited = await checkRateLimit("deleteAccount", 10);
  if (limited) return limited;
  const { getOptionalViewer, getSupabaseUserId } = await import("./queries");
  const viewer = await getOptionalViewer();
  if (!viewer) {
    return { error: t("profile.signIn") };
  }

  const supabaseUserId = await getSupabaseUserId();
  if (!supabaseUserId) {
    log.warn("delete.no_supabase_user", { viewerId: viewer.id });
    return { error: "Could not resolve your account. Please refresh the page and try again." };
  }

  let clerkUserId: string | null = null;
  if (clerkConfigured) {
    try {
      const { auth } = await import("@clerk/nextjs/server");
      const { userId } = await auth();
      clerkUserId = userId;
    } catch (err) {
      log.warn("delete.clerk_auth_failed", { err: String(err) });
    }
  }

  const cloudinaryAssets: { publicId: string; resourceType: "image" | "video" }[] = [];
  const supabaseObjects: { bucket: BucketName; key: string }[] = [];
  let candidateProfileId: string | null = null;
  let employerProfileId: string | null = null;
  try {
    const candidateProfile = await candidateProfilesRepository.findByUserId(supabaseUserId);
    if (candidateProfile) {
      candidateProfileId = candidateProfile.id;
      const [documents, videos] = await Promise.all([
        candidateProfilesRepository.listDocuments(candidateProfile.id),
        candidateProfilesRepository.listVideos(candidateProfile.id),
      ]);
      for (const doc of documents) {
        if (doc.cloudinary_public_id) {
          cloudinaryAssets.push({ publicId: doc.cloudinary_public_id, resourceType: "image" });
        }
        if (doc.storage_key) {
          const bucket = bucketForDocumentKind(doc.kind);
          if (bucket) {
            supabaseObjects.push({ bucket, key: doc.storage_key });
          }
        }
      }
      for (const video of videos) {
        if (video.cloudinary_public_id) {
          cloudinaryAssets.push({ publicId: video.cloudinary_public_id, resourceType: "video" });
        }
        if (video.storage_key) {
          supabaseObjects.push({ bucket: "videos", key: video.storage_key });
        }
      }
    }
    const employerProfile = await employerProfilesRepository.findByUserId(supabaseUserId);
    if (employerProfile) {
      employerProfileId = employerProfile.id;
      if (employerProfile.logo_cloudinary_public_id) {
        cloudinaryAssets.push({ publicId: employerProfile.logo_cloudinary_public_id, resourceType: "image" });
      }
      if (employerProfile.logo_storage_key) {
        supabaseObjects.push({ bucket: "candidate-photos", key: employerProfile.logo_storage_key });
      }
    }
  } catch (err) {
    log.warn("delete.gather_cloudinary_failed", { supabaseUserId, err: String(err) });
  }

  try {
    const { withTransaction } = await import("@/lib/server/db");
    const userId = supabaseUserId;
    await withTransaction(async (tx) => {
      if (candidateProfileId) {
        await verificationsRepository.deleteByCandidateProfileId(tx, candidateProfileId);
        await tx.query(`DELETE FROM candidate_documents WHERE candidate_profile_id = $1`, [candidateProfileId]);
        await tx.query(`DELETE FROM candidate_videos WHERE candidate_profile_id = $1`, [candidateProfileId]);
        await tx.query(`DELETE FROM applications WHERE candidate_id = $1`, [candidateProfileId]);
        await tx.query(`DELETE FROM messages WHERE candidate_id = $1`, [candidateProfileId]);
        await tx.query(`DELETE FROM saved_candidates WHERE candidate_id = $1`, [candidateProfileId]);
        await tx.query(`DELETE FROM unlocked_contacts WHERE candidate_id = $1`, [candidateProfileId]);
        await tx.query(`DELETE FROM profile_views WHERE candidate_id = $1`, [candidateProfileId]);
      }
      if (employerProfileId) {
        await verificationsRepository.deleteByEmployerProfileId(tx, employerProfileId);
        await tx.query(`DELETE FROM jobs WHERE employer_id = $1`, [employerProfileId]);
        await tx.query(`DELETE FROM applications WHERE employer_id = $1`, [employerProfileId]);
        await tx.query(`DELETE FROM messages WHERE employer_id = $1`, [employerProfileId]);
        await tx.query(`DELETE FROM saved_candidates WHERE employer_id = $1`, [employerProfileId]);
        await tx.query(`DELETE FROM unlocked_contacts WHERE employer_id = $1`, [employerProfileId]);
        await tx.query(`DELETE FROM search_events WHERE employer_id = $1`, [employerProfileId]);
        await tx.query(`DELETE FROM entitlements WHERE employer_id = $1`, [employerProfileId]);
      }
      await tx.query(`DELETE FROM candidate_drafts WHERE user_id = $1`, [userId]);
      await userRolesRepository.deleteAllForUser(tx, userId);
      await candidateProfilesRepository.softDeleteByUserId(tx, userId);
      await employerProfilesRepository.softDeleteByUserId(tx, userId);
      await usersRepository.updateStatus(tx, userId, "deleted");
    });
    log.info("delete.supabase_success", { userId: supabaseUserId });
  } catch (err) {
    log.error("delete.supabase_failed", { supabaseUserId, err: err instanceof Error ? err.message : String(err) });
    return { error: "Could not delete your account from the database. Please try again or contact support." };
  }

  if (cloudinaryAssets.length > 0) {
    try {
      const { deleteCloudinaryAsset } = await import("@/lib/server/cloudinary/cloudinary-upload");
      await Promise.all(
        cloudinaryAssets.map((asset) => deleteCloudinaryAsset(asset.publicId, asset.resourceType)),
      );
    } catch (err) {
      log.warn("delete.cloudinary_cleanup_failed", { count: cloudinaryAssets.length, err: String(err) });
    }
  }

  if (supabaseObjects.length > 0) {
    try {
      await Promise.all(
        supabaseObjects.map((obj) => deleteFile(obj.bucket, obj.key)),
      );
    } catch (err) {
      log.warn("delete.supabase_storage_cleanup_failed", { count: supabaseObjects.length, err: String(err) });
    }
  }

  try {
    if (clerkUserId) {
      const client = getClerkBackend();
      await client.users.deleteUser(clerkUserId);
    }
  } catch (err) {
    log.warn("delete.clerk_failed", { clerkUserId, err: String(err) });
  }

  await clearSession();
  redirect("/?account_deleted=1");
}

export async function saveProfile(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const limited = await checkRateLimit("saveProfile", 30);
  if (limited) return limited;
  const { getOptionalViewer } = await import("./queries");
  const viewer = await getOptionalViewer();
  if (!viewer) {
    return { error: t("profile.signIn") };
  }
  const photoFile = filePart(formData.get("photo"));
  const resumeFile = filePart(formData.get("resume"));
  const input: ProfileInput = {
    name: text(formData, "name"),
    headline: text(formData, "headline"),
    category: text(formData, "category"),
    field: text(formData, "field"),
    qualification: text(formData, "qualification"),
    county: text(formData, "county"),
    years: text(formData, "years"),
    availability: text(formData, "availability"),
    visible: text(formData, "visible") === "true",
    rateLabel: text(formData, "rateLabel"),
    bio: text(formData, "bio"),
    skills: text(formData, "skills"),
    phone: text(formData, "phone"),
    email: text(formData, "email"),
    photo: photoFile ? { bytes: Buffer.from(await photoFile.arrayBuffer()), mime: photoFile.type } : null,
    resume: resumeFile
      ? { bytes: Buffer.from(await resumeFile.arrayBuffer()), mime: resumeFile.type, filename: resumeFile.name }
      : null,
    removePhoto: text(formData, "removePhoto") === "true",
    removeResume: text(formData, "removeResume") === "true",
  };
  const saved = await marketplace.saveProfile(viewer, input);
  if (!saved.ok) {
    const messages: Record<string, string> = {
      forbidden: t("profile.candidatesOnly"),
      required: t("profile.required"),
      invalid: t("profile.invalid"),
      photo: t("profile.photoType"),
      resume: t("profile.resumeType"),
    };
    return { error: messages[saved.code] ?? t("profile.invalid") };
  }
  const persisted = await persistCandidateToSupabase(viewer.id, {
    name: input.name,
    headline: input.headline,
    field: input.field,
    qualification: input.qualification,
    years: input.years,
    availability: input.availability,
    rateLabel: input.rateLabel,
    bio: input.bio,
    skills: input.skills,
    phone: input.phone,
    email: input.email,
    visible: input.visible,
  });
  if (!persisted.ok) {
    return { error: persisted.error };
  }
  if (input.photo) {
    const photoResult = await uploadMedia({
      userId: viewer.id,
      profileId: persisted.profileId ?? "",
      kind: "photo",
      bytes: input.photo.bytes,
      mime: input.photo.mime,
      filename: photoFile?.name,
    });
    if (!photoResult.ok) {
      return { error: `Profile saved, but photo upload failed: ${photoResult.error.message}. Please re-upload.` };
    }
  }
  if (input.resume) {
    const resumeResult = await uploadMedia({
      userId: viewer.id,
      profileId: persisted.profileId ?? "",
      kind: "resume",
      bytes: input.resume.bytes,
      mime: input.resume.mime,
      filename: input.resume.filename,
    });
    if (!resumeResult.ok) {
      return { error: `Profile saved, but resume upload failed: ${resumeResult.error.message}. Please re-upload.` };
    }
  }
  redirect(`/talent/${saved.id}?saved=1`);
}

async function requestOrigin() {
  if (process.env.APP_URL) {
    return process.env.APP_URL.replace(/\/$/, "");
  }
  const headerList = await headers();
  const host = headerList.get("x-forwarded-host") ?? headerList.get("host") ?? "localhost:3000";
  const proto = headerList.get("x-forwarded-proto") ?? "http";
  return `${proto}://${host}`;
}

export async function beginPayment(formData: FormData) {
  const limited = await checkRateLimit("beginPayment", 10);
  if (limited) redirect(`/pricing?error=rate_limit`);
  const { getOptionalViewer } = await import("./queries");
  const viewer = await getOptionalViewer();
  if (!viewer) {
    redirect("/sign-in/employer");
  }
  const planValue = text(formData, "plan");
  const providerValue = text(formData, "provider");
  if (!isPlan(planValue) || !isProvider(providerValue)) {
    redirect("/pricing?error=plan");
  }
  const phone = providerValue === "mpesa" ? normalizeKenyaPhone(text(formData, "phone")) : "";
  if (providerValue === "mpesa" && !phone) {
    redirect("/pricing?error=phone");
  }
  const started = await marketplace.startPayment(
    viewer,
    { plan: planValue, provider: providerValue, phone: phone || "" },
    providerMode(providerValue),
    await requestOrigin(),
  );
  if (!started.ok) {
    redirect(`/pricing?error=${started.code}`);
  }
  redirect(started.payment.checkoutUrl ?? `/checkout/${started.payment.id}`);
}

export async function completeSandbox(formData: FormData) {
  if (process.env.NODE_ENV === "production") {
    redirect("/pricing?error=provider");
  }
  const { getOptionalViewer } = await import("./queries");
  const viewer = await getOptionalViewer();
  const paymentId = text(formData, "paymentId");
  if (!viewer) {
    redirect("/sign-in");
  }
  const result = await marketplace.completeSandbox(viewer, paymentId);
  if (!result.ok) {
    redirect(`/checkout/${paymentId}?error=1`);
  }
  redirect("/pricing?subscribed=1");
}

export async function sendTestimony(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const limited = await checkRateLimit("sendTestimony", 30);
  if (limited) return limited;
  const { getOptionalViewer } = await import("./queries");
  const viewer = await getOptionalViewer();
  if (!viewer) {
    return { error: t("testimony.signIn") };
  }
  const quote = text(formData, "quote").trim();
  const roleLine = text(formData, "roleLine").trim();
  const rating = Number(text(formData, "rating"));
  if (quote.length < 20 || quote.length > 600 || roleLine.length < 2 || roleLine.length > 80) {
    return { error: t("testimony.invalid") };
  }
  if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
    return { error: t("testimony.invalid") };
  }
  await marketplace.addTestimony({
    name: viewer.name,
    roleLine,
    quote,
    rating,
  });
  redirect("/?testimony=1");
}

export async function sendContact(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const limited = await checkRateLimit("sendContact", 30);
  if (limited) return limited;
  const name = text(formData, "name").trim();
  const email = text(formData, "email").trim();
  const message = text(formData, "message").trim();
  if (name.length < 2 || message.length < 10 || message.length > 2000 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: t("contact.invalid") };
  }
  await marketplace.addMessage({ name, email, message });
  redirect("/contact?sent=1");
}

export async function saveEmployerProfile(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const limited = await checkRateLimit("saveEmployerProfile", 30);
  if (limited) return limited;
  const { getOptionalViewer } = await import("./queries");
  const viewer = await getOptionalViewer();
  if (!viewer) {
    return { error: t("auth.signInTitle") };
  }
  const saved = await marketplace.saveEmployerProfile(viewer, {
    organization: text(formData, "organization"),
    county: text(formData, "county"),
    about: text(formData, "about"),
  });
  if (!saved.ok) {
    return { error: saved.code === "forbidden" ? t("jobs.employersOnly") : t("jobs.invalid") };
  }
  const existingProfile = await marketplace.employerProfile(viewer.id);
  const details = existingProfile?.details;
  const persisted = await persistEmployerToSupabase(
    viewer.id,
    viewer.email,
    {
      organization: text(formData, "organization"),
      about: text(formData, "about"),
      contactName: details?.contactName ?? "",
      contactTitle: details?.contactTitle ?? "",
      contactPhone: details?.contactPhone ?? "",
      businessLocation: details?.address ?? details?.town ?? "",
      website: details?.website ?? "",
      details: (details ?? {}) as unknown as Record<string, unknown>,
    },
  );
  if (!persisted.ok) {
    return { error: persisted.error };
  }
  redirect("/employer/dashboard?saved=1");
}

export async function setCandidateSaved(formData: FormData) {
  const limited = await checkRateLimit("setCandidateSaved", 60);
  if (limited) return;
  const { getOptionalViewer } = await import("./queries");
  const viewer = await getOptionalViewer();
  if (!viewer) {
    redirect("/sign-in/employer");
  }
  const guard = await requireVerifiedEmployer(viewer.id);
  if (!guard.ok) {

    const rawReturnTo = text(formData, "returnTo");
    const returnTo = /^\/(hire|employer\/saved|employer\/candidates\/[a-z0-9-]+)(\?.*)?$/.test(rawReturnTo) ? rawReturnTo : "/hire";
    const separator = returnTo.includes("?") ? "&" : "?";
    redirect(`${returnTo}${separator}saveError=1`);
    return;
  }
  const candidateId = text(formData, "candidateId");
  const saved = text(formData, "saved") === "true";
  const result = await marketplace.setSavedCandidate(viewer, candidateId, saved);
  try {
    if (saved) {
      await employerProfilesRepository.saveCandidate(guard.profile.id, candidateId);
    } else {
      await employerProfilesRepository.removeSavedCandidate(guard.profile.id, candidateId);
    }
  } catch (err) {
    log.warn("supabase.saved_candidate.write_failed", {
      employerUserId: viewer.id,
      candidateId,
      saved,
      err: err instanceof Error ? err.message : String(err),
    });
  }
  const rawReturnTo = text(formData, "returnTo");
  const returnTo = /^\/(hire|employer\/saved|employer\/candidates\/[a-z0-9-]+)(\?.*)?$/.test(rawReturnTo) ? rawReturnTo : "/hire";
  const separator = returnTo.includes("?") ? "&" : "?";
  redirect(`${returnTo}${separator}${result.ok ? "saved" : "saveError"}=${saved ? "1" : "0"}`);
}

export async function unlockCandidate(formData: FormData) {
  const limited = await checkRateLimit("unlockCandidate", 10);
  if (limited) return;
  const { getOptionalViewer, getSupabaseUserId } = await import("./queries");
  const viewer = await getOptionalViewer();
  if (!viewer) {
    redirect("/sign-in/employer");
  }
  const guard = await requireVerifiedEmployer(viewer.id);
  if (!guard.ok) {
    redirect("/employer/verification");
    return;
  }
  const candidateId = text(formData, "candidateId");
  const rawReturnTo = text(formData, "returnTo");
  const returnTo = /^\/employer\/candidates\/[a-z0-9-]+(\?.*)?$/.test(rawReturnTo) ? rawReturnTo : `/employer/candidates/${candidateId}`;
  const separator = returnTo.includes("?") ? "&" : "?";

  const supabaseUserId = await getSupabaseUserId();
  if (!supabaseUserId) {
    redirect(`${returnTo}${separator}unlockError=no_entitlement`);
    return;
  }

  try {
    await entitlementsService.unlock(supabaseUserId, candidateId);
    revalidatePath(`/employer/candidates/${candidateId}`);
    redirect(`${returnTo}${separator}unlocked=1`);
  } catch (err) {
    if (err === ErrNoActiveEntitlement || err === ErrEntitlementExpired) {
      redirect("/employer/pricing");
      return;
    }
    if (err === ErrEntitlementExhausted) {
      redirect(`${returnTo}${separator}unlockError=limit_reached`);
      return;
    }
    log.warn("unlockCandidate.failed", {
      employerUserId: viewer.id,
      candidateId,
      err: err instanceof Error ? err.message : String(err),
    });
    redirect(`${returnTo}${separator}unlockError=server`);
  }
}

export async function postJob(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const limited = await checkRateLimit("postJob", 30);
  if (limited) return limited;
  const { getOptionalViewer } = await import("./queries");
  let viewer = await getOptionalViewer();
  if (!viewer && clerkConfigured) {
    try {
      const { auth, currentUser } = await import("@clerk/nextjs/server");
      const { userId } = await auth();
      if (userId) {
        const clerkUser = await currentUser();
        const email = clerkUser?.primaryEmailAddress?.emailAddress ?? clerkUser?.emailAddresses[0]?.emailAddress ?? "";
        const name = clerkUser?.fullName || clerkUser?.firstName || email;
        const direct = await marketplace.syncClerk({ clerkId: userId, email, name });
        if (direct) viewer = { ...direct, isAdmin: false };
      }
    } catch (err) {
      log.warn("postjob.clerk_sync_failed", { err: String(err) });
    }
  }
  if (!viewer) {
    return { error: t("jobs.signIn") };
  }
  const employerGuard = await requireVerifiedEmployer(viewer.id);
  if (!employerGuard.ok) {
    return { error: employerGuard.code === "verification_pending" ? t("employer.verificationPending") : t("jobs.employersOnly") };
  }
  const title = text(formData, "title").trim();
  const description = text(formData, "description").trim();
  const category = text(formData, "category");
  const field = text(formData, "field");
  const qualification = text(formData, "qualification");
  const county = text(formData, "county");
  const employmentType = text(formData, "employmentType");
  const skills = text(formData, "skills").split(",").map((skill) => skill.trim()).filter(Boolean).slice(0, 20);
  const experienceMinYears = Number(text(formData, "experienceMinYears"));
  const applicationDeadline = text(formData, "applicationDeadline").trim() || null;
  if (!isCategory(category) || !fieldBelongs(category, field) || title.length < 4 || description.length < 20) {
    return { error: t("jobs.invalid") };
  }
  if (!qualifications.includes(qualification as (typeof qualifications)[number]) || !counties.includes(county)) {
    return { error: t("jobs.invalid") };
  }
  if (!employmentTypes.includes(employmentType as (typeof employmentTypes)[number]) || !Number.isInteger(experienceMinYears) || experienceMinYears < 0 || experienceMinYears > 60 || skills.some((skill) => skill.length > 60)) {
    return { error: t("jobs.invalid") };
  }
  if (applicationDeadline && (!/^\d{4}-\d{2}-\d{2}$/.test(applicationDeadline) || Number.isNaN(Date.parse(`${applicationDeadline}T00:00:00Z`)))) {
    return { error: t("jobs.invalid") };
  }
  const saved = await marketplace.addJob(viewer, {
    title,
    description,
    category,
    field,
    qualification,
    county,
    employmentType: employmentType as (typeof employmentTypes)[number],
    skills,
    experienceMinYears,
    applicationDeadline,
  });
  if (!saved.ok) {
    return { error: t("jobs.employersOnly") };
  }
  redirect("/jobs?posted=1");
}

export async function applyToJob(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const limited = await checkRateLimit("applyToJob", 30);
  if (limited) return limited;
  const { getOptionalViewer } = await import("./queries");
  const viewer = await getOptionalViewer();
  if (!viewer) redirect("/sign-in/candidate");
  const result = await marketplace.applyForJob(viewer, text(formData, "jobId"), text(formData, "message"));
  if (!result.ok) {
    const messages: Record<string, string> = {
      forbidden: "Complete and publish a visible candidate profile before applying.",
      closed: "Applications for this opportunity are closed.",
      duplicate: "You have already applied for this opportunity.",
      invalid: "Write an application message between 20 and 2,000 characters.",
    };
    return { error: messages[result.code] ?? "Your application could not be submitted." };
  }
  redirect("/candidate/dashboard?applied=1");
}

export async function reviewJobApplication(formData: FormData) {
  const limited = await checkRateLimit("reviewJobApplication", 10);
  if (limited) return;
  const { getOptionalViewer } = await import("./queries");
  const viewer = await getOptionalViewer();
  if (!viewer) redirect("/sign-in/employer");
  const status = text(formData, "status");
  const applicationId = text(formData, "applicationId");
  const jobId = text(formData, "jobId");
  if (status !== "reviewed" && status !== "declined") redirect("/employer/dashboard");
  await marketplace.reviewApplication(viewer, applicationId, status);
  redirect(`/employer/jobs/${encodeURIComponent(jobId)}/applications?updated=1`);
}
/**
 * @deprecated Use {@link initiateCandidatePublication} instead. This action
 * publishes the profile immediately without the required video check or
 * publication fee payment. Retained only for backward compatibility.
 */
export async function completeCandidateOnboarding(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const limited = await checkRateLimit("completeCandidateOnboarding", 30);
  if (limited) return limited;
  const { getOptionalViewer } = await import("./queries");
  const viewer = await getOptionalViewer();
  if (!viewer) {
    return { error: t("profile.signIn") };
  }
  const detailsRaw = formData.get("details");
  let detailsValue: unknown = null;
  if (typeof detailsRaw === "string") {
    const json = safeParseJson(detailsRaw);
    if (!json.ok) {
      return { error: json.error };
    }
    detailsValue = json.value;
  }
  const parsed = parseCandidateDetails(detailsValue);
  if (!parsed.ok) {
    return { error: parsed.error };
  }
  const photoFile = filePart(formData.get("photo"));
  const resumeFile = filePart(formData.get("resume"));
  const personal = parsed.details.personal;
  const fields = fieldsFor(personal.category);
  const field = personal.field || fields[0]?.name || "";
  const rateLabel = personal.rateLabel || fields.find((f) => f.name === field)?.rate || rateLabels[1];
  const qualification = personal.qualification || qualifications[2];
  const availability = availabilities.some((a) => a === parsed.details.preferences.availability)
    ? parsed.details.preferences.availability
    : availabilities[0];
  const result = await marketplace.publishCandidate(viewer.id, {
    name: personal.name,
    headline: personal.headline,
    category: personal.category,
    field,
    qualification,
    county: personal.county,
    years: personal.years,
    rateLabel,
    bio: personal.bio,
    skills: "",
    phone: personal.phone,
    email: personal.email,
    photo: photoFile ? { bytes: Buffer.from(await photoFile.arrayBuffer()), mime: photoFile.type } : null,
    resume: resumeFile ? { bytes: Buffer.from(await resumeFile.arrayBuffer()), mime: resumeFile.type, filename: resumeFile.name } : null,
    details: { ...parsed.details, personal: { ...personal, field, rateLabel, qualification }, preferences: { ...parsed.details.preferences, availability } },
  });
  if (!result.ok) {
    const messages: Record<string, string> = {
      forbidden: t("profile.candidatesOnly"),
      required: parsed.details.skillRecords.length === 0
        ? "Add at least one skill before publishing."
        : !field
          ? "Select your professional field before publishing."
          : "Add your name, a headline, a short professional summary, a phone number, county, and profession.",
      invalid: t("profile.invalid"),
      photo: t("profile.photoType"),
      resume: t("profile.resumeType"),
    };
    return { error: messages[result.code] ?? t("profile.invalid") };
  }
  const persisted = await persistCandidateToSupabase(viewer.id, {
    name: personal.name,
    headline: personal.headline,
    field,
    qualification,
    years: personal.years,
    availability,
    rateLabel,
    bio: personal.bio,
    skills: "",
    phone: personal.phone,
    email: personal.email,
    visible: parsed.details.visibility === "public",
    details: { ...parsed.details, personal: { ...personal, field, rateLabel, qualification }, preferences: { ...parsed.details.preferences, availability } } as unknown as Record<string, unknown>,
  });
  if (!persisted.ok) {
    return { error: persisted.error };
  }
  if (photoFile) {
    const photoResult = await uploadMedia({
      userId: viewer.id,
      profileId: persisted.profileId ?? "",
      kind: "photo",
      bytes: Buffer.from(await photoFile.arrayBuffer()),
      mime: photoFile.type,
      filename: photoFile.name,
    });
    if (!photoResult.ok) {
      return { error: `Profile saved, but photo upload failed: ${photoResult.error.message}. Please re-upload.` };
    }
  }
  if (resumeFile) {
    const resumeResult = await uploadMedia({
      userId: viewer.id,
      profileId: persisted.profileId ?? "",
      kind: "resume",
      bytes: Buffer.from(await resumeFile.arrayBuffer()),
      mime: resumeFile.type,
      filename: resumeFile.name,
    });
    if (!resumeResult.ok) {
      return { error: `Profile saved, but resume upload failed: ${resumeResult.error.message}. Please re-upload.` };
    }
  }
  if (clerkConfigured) {
    try {
      const { auth } = await import("@clerk/nextjs/server");
      const { userId } = await auth();
      if (userId) await syncRoleMetadataBestEffort(userId, "candidate");
    } catch (err) {
      log.warn("role.metadata.sync_failed", { role: "candidate", err: String(err) });
    }
  }
  redirect(`/talent/${result.id}?saved=1`);
}

export async function initiateCandidatePublication(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const limited = await checkRateLimit("initiateCandidatePublication", 10);
  if (limited) return limited;
  const { getOptionalViewer, getSupabaseUserId } = await import("./queries");
  const viewer = await getOptionalViewer();
  if (!viewer) {
    return { error: t("profile.signIn") };
  }
  const supabaseUserId = await getSupabaseUserId();
  if (!supabaseUserId) {
    return { error: "Your account is not yet synchronized. Please try again in a moment." };
  }

  const detailsRaw = formData.get("details");
  let detailsValue: unknown = null;
  if (typeof detailsRaw === "string") {
    const json = safeParseJson(detailsRaw);
    if (!json.ok) {
      return { error: json.error };
    }
    detailsValue = json.value;
  }
  const parsed = parseCandidateDetails(detailsValue);
  if (!parsed.ok) {
    return { error: parsed.error };
  }

  const personal = parsed.details.personal;
  const fields = fieldsFor(personal.category);
  const field = personal.field || fields[0]?.name || "";
  const rateLabel = personal.rateLabel || fields.find((f) => f.name === field)?.rate || rateLabels[1];
  const qualification = personal.qualification || qualifications[2];
  const availability = availabilities.some((a) => a === parsed.details.preferences.availability)
    ? parsed.details.preferences.availability
    : availabilities[0];

  const provider = text(formData, "provider");
  const phone = text(formData, "phone");
  if (provider !== "paypal" && provider !== "mpesa") {
    return { error: "Select a payment provider." };
  }

  const publishLimited = await rateLimit(`publish:${viewer.id}`, 10, 60 * 60 * 1000);
  if (!publishLimited.allowed) {
    return { error: "Too many publish attempts. Please try again later." };
  }

  const persisted = await persistCandidateToSupabase(viewer.id, {
    name: personal.name,
    headline: personal.headline,
    field,
    qualification,
    years: personal.years,
    availability,
    rateLabel,
    bio: personal.bio,
    skills: parsed.details.skillRecords.map((s) => s.label).join(", "),
    phone: personal.phone,
    email: personal.email,
    visible: false,
    profileStatus: "draft",
    details: { ...parsed.details, personal: { ...personal, field, rateLabel, qualification }, preferences: { ...parsed.details.preferences, availability } } as unknown as Record<string, unknown>,
  });
  if (!persisted.ok) {
    return { error: persisted.error };
  }

  const profileId = persisted.profileId ?? "";
  if (!profileId) {
    return { error: "Could not resolve your profile. Please try again." };
  }

  const photoFile = formData.get("photo");
  const resumeFile = formData.get("resume");
  if (photoFile instanceof File && photoFile.size > 0) {
    const photoResult = await uploadMedia({
      userId: supabaseUserId,
      profileId,
      kind: "photo",
      bytes: Buffer.from(await photoFile.arrayBuffer()),
      mime: photoFile.type,
      filename: photoFile.name,
    });
    if (!photoResult.ok) {
      log.warn("onboarding.publish.photo_upload_failed", { profileId, err: String(photoResult.error) });
      return { error: `Profile saved, but photo upload failed: ${photoResult.error.message}. Please re-upload your photo.` };
    }
    log.info("onboarding.publish.photo_uploaded", { profileId });
  }
  if (resumeFile instanceof File && resumeFile.size > 0) {
    const resumeResult = await uploadMedia({
      userId: supabaseUserId,
      profileId,
      kind: "resume",
      bytes: Buffer.from(await resumeFile.arrayBuffer()),
      mime: resumeFile.type,
      filename: resumeFile.name,
    });
    if (!resumeResult.ok) {
      log.warn("onboarding.publish.resume_upload_failed", { profileId, err: String(resumeResult.error) });
      return { error: `Profile saved, but resume upload failed: ${resumeResult.error.message}. Please re-upload your resume.` };
    }
    log.info("onboarding.publish.resume_uploaded", { profileId });
  }

  try {
    const { publicationValidationService } = await import("@/lib/server/services/publication-validation.service");
    const validation = await publicationValidationService.validate(profileId);
    if (!validation.ok) {
      if (validation.code === "video_required") {
        return { error: "Upload at least one video introduction to publish your profile." };
      }
      return { error: `Complete the following required fields before publishing: ${(validation.missing ?? []).join(", ")}.` };
    }

    const { withTransaction } = await import("@/lib/server/db");
    const { publicationPaymentsRepository } = await import("@/lib/server/repositories/publication-payments.repository");

    if (process.env.NODE_ENV === "production") {
      log.warn("onboarding.publish.provider_unavailable", { profileId, provider });
      return { error: "Payment provider is not configured. Please try again later." };
    }

    const paymentRef = `test-bypass-${crypto.randomUUID()}`;
    await withTransaction(async (tx) => {
      const payment = await publicationPaymentsRepository.create({
        candidateProfileId: profileId,
        packageId: null,
        provider: provider as "mpesa" | "paypal",
        providerRef: paymentRef,
        amountCents: 50_000,
        currency: "KES",
        phone: provider === "mpesa" ? (phone || null) : null,
        checkoutUrl: null,
      });
      await publicationPaymentsRepository.settlePaid(tx, payment.id);
      await publicationPaymentsRepository.publishProfile(tx, profileId, payment.id);
    });

    log.info("onboarding.publish.bypass", { profileId, provider, providerRef: paymentRef });
    redirect(`/candidate/dashboard?published=1`);
  } catch (err) {
    if (err instanceof DomainError) {
      const messages: Record<string, string> = {
        video_required: "Upload at least one video introduction to publish your profile.",
        payment_in_progress: "A payment is already in progress. Please complete or cancel it before starting a new one.",
        provider_unavailable: "Payment service is currently unavailable. Please try again later.",
        forbidden: "This action is for candidates only.",
        not_found: "Could not find your profile. Please try again.",
      };
      return { error: messages[err.code] ?? err.message };
    }
    throw err;
  }
}


export async function saveCandidateDraft(formData: FormData): Promise<{ error?: string; notice?: string }> {
  const limited = await checkRateLimit("saveCandidateDraft", 60);
  if (limited) return { error: limited.error };
  const { getOptionalViewer, getSupabaseUserId } = await import("./queries");
  const viewer = await getOptionalViewer();
  if (!viewer) {
    return { error: t("profile.signIn") };
  }
  const detailsRaw = formData.get("details");
  let detailsValue: unknown = null;
  if (typeof detailsRaw === "string") {
    const json = safeParseJson(detailsRaw);
    if (!json.ok) {
      log.warn("onboarding.draft.parse_failed", { userId: viewer.id, error: json.error });
      return { error: json.error };
    }
    detailsValue = json.value;
  }
  const parsed = parseCandidateDetails(detailsValue);
  if (!parsed.ok) {
    return { error: parsed.error };
  }

  const supabaseUserId = await getSupabaseUserId();
  if (!supabaseUserId) {
    return { error: "Your account is not yet synchronized. Please try again in a moment." };
  }

  try {
    const stepRaw = formData.get("step");
    const stepNumber = typeof stepRaw === "string" ? Math.max(1, Math.min(8, parseInt(stepRaw, 10) || 1)) : 1;
    await candidateProfilesRepository.upsertDraft(supabaseUserId, stepNumber, parsed.details as unknown as Record<string, unknown>);
    log.info("onboarding.draft.saved", { userId: viewer.id, step: stepNumber });
    return { notice: "Progress saved." };
  } catch (err) {
    log.warn("onboarding.draft.save_failed", {
      userId: viewer.id,
      err: err instanceof Error ? err.message : String(err),
    });
    return { error: "Progress could not be saved. Please try again." };
  }
}

export async function completeEmployerOnboarding(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const limited = await checkRateLimit("completeEmployerOnboarding", 30);
  if (limited) return limited;
  const { getOptionalViewer } = await import("./queries");
  const viewer = await getOptionalViewer();
  if (!viewer) {
    return { error: t("auth.signInTitle") };
  }
  const detailsRaw = formData.get("details");
  let detailsValue: unknown = null;
  if (typeof detailsRaw === "string") {
    const json = safeParseJson(detailsRaw);
    if (!json.ok) {
      return { error: json.error };
    }
    detailsValue = json.value;
  }
  const previousProfile = await marketplace.employerProfile(viewer.id);
  const parsed = parseEmployerDetails(detailsValue, previousProfile?.details?.logoFile ?? null);
  if (!parsed.ok) {
    return { error: parsed.error };
  }
  const logoFile = filePart(formData.get("logo"));
  const result = await marketplace.publishEmployer(viewer.id, {
    organization: text(formData, "organization"),
    county: text(formData, "county"),
    about: text(formData, "about"),
    details: parsed.details,
    logo: logoFile ? { bytes: Buffer.from(await logoFile.arrayBuffer()), mime: logoFile.type } : null,
  });
  if (!result.ok) {
    const messages: Record<string, string> = {
      forbidden: t("jobs.employersOnly"),
      invalid: t("jobs.invalid"),
      photo: t("profile.photoType"),
    };
    return { error: messages[result.code] ?? t("jobs.invalid") };
  }
  const persisted = await persistEmployerToSupabase(
    viewer.id,
    viewer.email,
    {
      organization: text(formData, "organization"),
      about: text(formData, "about"),
      contactName: parsed.details.contactName,
      contactTitle: parsed.details.contactTitle,
      contactPhone: parsed.details.contactPhone,
      businessLocation: parsed.details.address || parsed.details.town,
      website: parsed.details.website,
      details: parsed.details as unknown as Record<string, unknown>,
    },
  );
  if (!persisted.ok) {
    return { error: persisted.error };
  }
  if (logoFile) {
    log.info("employer.logo.upload_start", {
      userId: viewer.id,
      profileId: persisted.profileId,
      fileSize: logoFile.size,
      fileType: logoFile.type,
      fileName: logoFile.name,
    });
    const logoResult = await uploadMedia({
      userId: viewer.id,
      profileId: persisted.profileId ?? "",
      kind: "logo",
      bytes: Buffer.from(await logoFile.arrayBuffer()),
      mime: logoFile.type,
      filename: logoFile.name,
    });
    if (!logoResult.ok) {
      log.error("employer.logo.upload_failed", {
        userId: viewer.id,
        profileId: persisted.profileId,
        errorCode: logoResult.error.code,
        errorMessage: logoResult.error.message,
        fileType: logoFile.type,
        fileSize: logoFile.size,
      });
      return { error: `Logo upload failed: ${logoResult.error.message}` };
    }
    log.info("employer.logo.upload_success", {
      userId: viewer.id,
      profileId: persisted.profileId,
      publicId: "cloudinary" in logoResult ? logoResult.cloudinary.publicId : null,
      cdnUrl: "cloudinary" in logoResult ? logoResult.cloudinary.cdnUrl : null,
    });
  }
  if (clerkConfigured) {
    try {
      const { auth } = await import("@clerk/nextjs/server");
      const { userId } = await auth();
      if (userId) await syncRoleMetadataBestEffort(userId, "employer");
    } catch (err) {
      log.warn("role.metadata.sync_failed", { role: "employer", err: String(err) });
    }
  }
  redirect("/employer/dashboard?saved=1");
}
export async function recordProfileView(candidateId: string): Promise<void> {
  const { getOptionalViewer } = await import("./queries");
  const viewer = await getOptionalViewer();
  if (!viewer) return;
  await eventsService.recordProfileView(candidateId, viewer.id, viewer.role ?? "unknown");
}

export async function recordSearchEvent(
  query: string,
  filters: Record<string, unknown>,
  resultCount: number,
): Promise<void> {
  const { getOptionalViewer } = await import("./queries");
  const viewer = await getOptionalViewer();
  if (!viewer) return;
  try {
    await eventsService.recordSearch(viewer.id, query, filters, resultCount);
  } catch (err) {
    log.warn("search.event_record_failed", { err: String(err) });
  }
}

export type SendMessageResult =
  | { ok: true; messageId: string }
  | { ok: false; code: "candidate_not_unlocked" | "no_active_entitlement" | "invalid" | "rate_limited" | "server" | "verification_pending" };

export async function sendMessage(candidateId: string, subject: string, body: string): Promise<SendMessageResult> {
  const limited = await checkRateLimit("sendMessage", 30);
  if (limited) return { ok: false, code: "rate_limited" };
  const { getOptionalViewer } = await import("./queries");
  const viewer = await getOptionalViewer();
  if (!viewer) {
    return { ok: false, code: "server" };
  }
  const employerGuard = await requireVerifiedEmployer(viewer.id);
  if (!employerGuard.ok) {
    return { ok: false, code: employerGuard.code === "verification_pending" ? "verification_pending" : "server" };
  }
  try {
    const message = await messagesService.send(viewer.id, { candidateId, subject, body });
    return { ok: true, messageId: message.id };
  } catch (err) {
    if (err instanceof DomainError) {
      if (err.code === "candidate_not_unlocked") return { ok: false, code: "candidate_not_unlocked" };
      if (err.code === "no_active_entitlement") return { ok: false, code: "no_active_entitlement" };
      if (err.code === "invalid_request" || err.code === "invalid_body") return { ok: false, code: "invalid" };
    }
    log.warn("message.send_failed", { candidateId, err: String(err) });
    return { ok: false, code: "server" };
  }
}

export async function markMessageAsRead(messageId: string): Promise<void> {
  const { getOptionalViewer } = await import("./queries");
  const viewer = await getOptionalViewer();
  if (!viewer) return;
  try {
    await messagesService.markAsRead(messageId, viewer.id);
  } catch (err) {
    log.warn("message.mark_read_failed", { messageId, err: String(err) });
  }
}
export async function applyToJobV2(input: {
  jobId: string;
  method: "written" | "prefilled";
  structuredData: ApplicationStructuredData;
  coverLetter: string;
  resumeFile: File | null;
  cvChoice: "written" | "prefilled";
  cvContent: string;
}): Promise<{ ok: boolean; error?: string; reference?: string }> {
  const limited = await checkRateLimit("applyToJobV2", 30);
  if (limited) return { ok: false, error: limited.error };
  const { getOptionalViewer } = await import("./queries");
  const viewer = await getOptionalViewer();
  if (!viewer) {
    return { ok: false, error: "Sign in to apply for this opportunity." };
  }

  const parsed = applicationStructuredDataSchema.safeParse(input.structuredData);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Please complete all required fields." };
  }

  if (input.resumeFile) {
    const bytes = Buffer.from(await input.resumeFile.arrayBuffer());
    const validation = validateFile("resume", bytes, input.resumeFile.type, input.resumeFile.name);
    if (!validation.ok) {
      const messages: Record<string, string> = {
        invalid_type: "Upload a PDF resume.",
        too_large: "Resume must be under 5 MB.",
        empty: "The resume file is empty.",
      };
      return { ok: false, error: messages[validation.code] ?? "Invalid resume file." };
    }
  }

  try {
    const result = await applicationsService.applyForJobV2(viewer.id, {
      jobId: input.jobId,
      method: input.method,
      structuredData: parsed.data,
      coverLetter: input.coverLetter,
      resumeStorageKey: null,
      cvChoice: input.cvChoice,
      cvContent: input.cvContent,
    });

    if (input.resumeFile) {
      try {
        const bytes = Buffer.from(await input.resumeFile.arrayBuffer());
        const storageKey = `${result.application.id}/resume.pdf`;
        await uploadFile("resumes", storageKey, bytes, input.resumeFile.type);
      } catch (err) {
        log.warn("application.resume.upload_failed", {
          applicationId: result.application.id,
          err: err instanceof Error ? err.message : String(err),
        });
      }
    }

    return { ok: true, reference: result.applicationReference };
  } catch (err) {
    if (err instanceof DomainError) {
      const messages: Record<string, string> = {
        not_found: "Complete and publish a visible candidate profile before applying.",
        forbidden: "You do not have permission to apply for this opportunity.",
        conflict: "You have already applied for this opportunity.",
        invalid_request: "Please complete all required fields.",
        registration_fee_not_paid: "Pay the one-time registration fee to unlock job applications.",
        cv_content_required: "Please write your CV content before submitting.",
        cv_prefill_unavailable: "Your uploaded CV could not be verified. Please try again or write a new CV.",
        resume_required_for_prefill: "You have no resume on file to prefill from. Please write a new CV or upload a resume.",
      };
      return { ok: false, error: messages[err.code] ?? "Your application could not be submitted." };
    }
    log.warn("application.submit_failed", {
      jobId: input.jobId,
      err: err instanceof Error ? err.message : String(err),
    });
    return { ok: false, error: "Your application could not be submitted. Please try again." };
  }
}

export async function deleteVideoAction(input: {
  videoId: string;
  profileId: string;
}): Promise<{ ok: boolean; error?: string }> {
  const limited = await checkRateLimit("deleteVideo", 30);
  if (limited) return { ok: false, error: limited.error };
  const { getOptionalViewer, getSupabaseUserId } = await import("./queries");
  const viewer = await getOptionalViewer();
  if (!viewer) {
    return { ok: false, error: "Sign in to manage your videos." };
  }
  const supabaseUserId = await getSupabaseUserId();
  if (!supabaseUserId) {
    return { ok: false, error: "Your account is not yet synchronized." };
  }
  try {
    await candidateVideosService.deleteVideo({
      candidateUserId: supabaseUserId,
      candidateProfileId: input.profileId,
      videoId: input.videoId,
    });

    revalidatePath("/candidate/videos");
    return { ok: true };
  } catch (err) {
    if (err instanceof DomainError) {
      if (err.code === "not_found") return { ok: false, error: "Video not found." };
      if (err.code === "forbidden") return { ok: false, error: "You can only delete your own videos." };
    }
    log.warn("candidate_video.delete_failed", {
      videoId: input.videoId,
      err: err instanceof Error ? err.message : String(err),
    });
    return { ok: false, error: "Could not delete the video. Please try again." };
  }
}

export async function deleteDocumentAction(input: {
  documentId: string;
  profileId: string;
}): Promise<{ ok: boolean; error?: string }> {
  const limited = await checkRateLimit("deleteDocument", 30);
  if (limited) return { ok: false, error: limited.error };
  const { getOptionalViewer, getSupabaseUserId } = await import("./queries");
  const viewer = await getOptionalViewer();
  if (!viewer) {
    return { ok: false, error: "Sign in to manage your documents." };
  }
  const supabaseUserId = await getSupabaseUserId();
  if (!supabaseUserId) {
    return { ok: false, error: "Your account is not yet synchronized." };
  }
  try {
    const profile = await candidateProfilesRepository.findById(input.profileId);
    if (!profile) {
      return { ok: false, error: "Document not found." };
    }
    if (profile.user_id !== supabaseUserId) {
      return { ok: false, error: "You can only delete your own documents." };
    }
    const docs = await candidateProfilesRepository.listDocuments(input.profileId);
    const doc = docs.find((d) => d.id === input.documentId);
    if (!doc) {
      return { ok: false, error: "Document not found." };
    }
    if (doc.cloudinary_public_id) {
      try {
        const { deleteCloudinaryAsset } = await import("@/lib/server/cloudinary/cloudinary-upload");
        await deleteCloudinaryAsset(doc.cloudinary_public_id, "image");
      } catch (err) {
        log.warn("candidate_document.cloudinary_delete_failed", {
          documentId: input.documentId,
          err: err instanceof Error ? err.message : String(err),
        });
      }
    }
    await candidateProfilesRepository.deleteDocument(input.documentId, input.profileId);

    revalidatePath("/candidate/documents");
    return { ok: true };
  } catch (err) {
    log.warn("candidate_document.delete_failed", {
      documentId: input.documentId,
      err: err instanceof Error ? err.message : String(err),
    });
    return { ok: false, error: "Could not delete the document. Please try again." };
  }
}

export async function toggleVisibilityAction(
  newVisibility: "visible" | "hidden",
): Promise<{ ok: boolean; error?: string }> {
  const limited = await checkRateLimit("toggleVisibility", 20);
  if (limited) return { ok: false, error: limited.error };
  const { getOptionalViewer, getSupabaseUserId } = await import("./queries");
  const viewer = await getOptionalViewer();
  if (!viewer) {
    return { ok: false, error: "Sign in to manage your visibility." };
  }
  const supabaseUserId = await getSupabaseUserId();
  if (!supabaseUserId) {
    return { ok: false, error: "Your account is not yet synchronized." };
  }
  try {
    await candidateProfilesRepository.updateVisibility(null, supabaseUserId, newVisibility);

    revalidatePath("/candidate/visibility");
    revalidatePath("/candidate/dashboard");
    revalidatePath("/candidate/settings");
    return { ok: true };
  } catch (err) {
    if (err instanceof DomainError && err.code === "not_found") {
      return { ok: false, error: "Profile not found, please complete onboarding first." };
    }
    log.warn("candidate.visibility.toggle_failed", {
      userId: supabaseUserId,
      err: err instanceof Error ? err.message : String(err),
    });
    return { ok: false, error: "Could not update visibility. Please try again." };
  }
}

export async function updateCandidateAccountInfo(input: {
  name: string;
  phone: string;
}): Promise<{ ok: boolean; error?: string }> {
  const limited = await checkRateLimit("updateCandidateAccountInfo", 10);
  if (limited) return { ok: false, error: limited.error };
  const { getOptionalViewer, getSupabaseUserId } = await import("./queries");
  const viewer = await getOptionalViewer();
  if (!viewer) {
    return { ok: false, error: "Sign in to manage your account." };
  }
  const supabaseUserId = await getSupabaseUserId();
  if (!supabaseUserId) {
    return { ok: false, error: "Your account is not yet synchronized." };
  }

  const name = input.name.trim();
  if (!name || name.length > 120) {
    return { ok: false, error: "Name is required and must be 120 characters or fewer." };
  }
  const phone = input.phone.trim();
  if (phone && (phone.length < 7 || phone.length > 20 || !/^[0-9+\-()\s]+$/.test(phone))) {
    return { ok: false, error: "Phone must be 7–20 characters and contain only digits, spaces, +, -, (, )." };
  }

  try {
    const profile = await candidateProfilesRepository.findByUserId(supabaseUserId);
    if (!profile) {
      return { ok: false, error: "Profile not found. Please complete your profile first." };
    }
    await candidateProfilesRepository.updateDetails(profile.id, { name, phone });
    revalidatePath("/candidate/settings");
    log.info("candidate.settings.account.updated", { userId: supabaseUserId, profileId: profile.id });
    return { ok: true };
  } catch (err) {
    log.warn("candidate.settings.account.update_failed", {
      userId: supabaseUserId,
      err: err instanceof Error ? err.message : String(err),
    });
    return { ok: false, error: "Could not save changes. Please try again." };
  }
}

export async function updateNotificationPreferencesAction(input: {
  category: NotificationCategory;
  enabled: boolean;
}): Promise<{ ok: boolean; error?: string }> {
  const limited = await checkRateLimit("updateNotificationPreferences", 20);
  if (limited) return { ok: false, error: limited.error };
  const { getOptionalViewer, getSupabaseUserId } = await import("./queries");
  const viewer = await getOptionalViewer();
  if (!viewer) {
    return { ok: false, error: "Sign in to manage your preferences." };
  }
  const supabaseUserId = await getSupabaseUserId();
  if (!supabaseUserId) {
    return { ok: false, error: "Your account is not yet synchronized." };
  }

  if (!isValidNotificationCategory(input.category)) {
    return { ok: false, error: "Invalid notification category." };
  }

  try {
    const profile = await candidateProfilesRepository.findByUserId(supabaseUserId);
    if (!profile) {
      return { ok: false, error: "Profile not found." };
    }
    const currentPrefs = readNotificationPreferences(profile.details);
    const nextPrefs: NotificationPreferences = {
      ...currentPrefs,
      [input.category]: input.enabled,
    };
    await candidateProfilesRepository.updateNotificationPreferences(profile.id, nextPrefs);
    revalidatePath("/candidate/settings");
    log.info("candidate.settings.preferences.updated", {
      userId: supabaseUserId,
      profileId: profile.id,
      category: input.category,
      enabled: input.enabled,
    });
    return { ok: true };
  } catch (err) {
    log.warn("candidate.settings.preferences.update_failed", {
      userId: supabaseUserId,
      err: err instanceof Error ? err.message : String(err),
    });
    return { ok: false, error: "Could not save preference. Please try again." };
  }
}

export async function submitVerificationDocumentsAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const limited = await checkRateLimit("submitVerification", 5);
  if (limited) return limited;
  const { getOptionalViewer, getSupabaseUserId } = await import("./queries");
  const viewer = await getOptionalViewer();
  if (!viewer) {
    return { error: "Sign in to submit verification documents." };
  }
  const supabaseUserId = await getSupabaseUserId();
  if (!supabaseUserId) {
    return { error: "Your account is not yet synchronized." };
  }

  const profileIdRaw = formData.get("profileId");
  if (typeof profileIdRaw !== "string" || !profileIdRaw) {
    return { error: "Missing profile reference." };
  }
  const profileId = profileIdRaw;

  const nationalIdFile = filePart(formData.get("nationalId"));
  if (!nationalIdFile) {
    return { error: "Please select your national ID document." };
  }

  const profile = await candidateProfilesRepository.findById(profileId);
  if (!profile) {
    return { error: "Profile not found." };
  }
  if (profile.user_id !== supabaseUserId) {
    return { error: "You can only submit documents for your own profile." };
  }

  const nationalIdBytes = Buffer.from(await nationalIdFile.arrayBuffer());
  const nationalIdUpload = await uploadMedia({
    userId: supabaseUserId,
    profileId,
    kind: "national-id",
    bytes: nationalIdBytes,
    mime: nationalIdFile.type,
    filename: nationalIdFile.name,
  });
  if (!nationalIdUpload.ok) {
    log.warn("verification.national_id.upload_failed", {
      profileId,
      err: nationalIdUpload.error.message,
    });
    return { error: "Upload failed, please try again." };
  }

  const nationalIdUrl = "cloudinary" in nationalIdUpload ? nationalIdUpload.cloudinary.cdnUrl : null;
  const nationalIdPublicId = "cloudinary" in nationalIdUpload ? nationalIdUpload.cloudinary.publicId : null;

  const supportingFiles: File[] = [];
  const supportingEntries = formData.getAll("supporting");
  for (const entry of supportingEntries) {
    if (entry instanceof File && entry.size > 0) {
      supportingFiles.push(entry);
    }
  }

  const supportingUploads: Array<{ cloudinaryUrl: string | null; cloudinaryPublicId: string | null; filename: string }> = [];
  for (const file of supportingFiles) {
    const bytes = Buffer.from(await file.arrayBuffer());
    const result = await uploadMedia({
      userId: supabaseUserId,
      profileId,
      kind: "certificate",
      bytes,
      mime: file.type,
      filename: file.name,
    });
    if (!result.ok) {
      log.warn("verification.supporting_doc.upload_failed", {
        profileId,
        filename: file.name,
        err: result.error.message,
      });
      continue;
    }
    supportingUploads.push({
      cloudinaryUrl: "cloudinary" in result ? result.cloudinary.cdnUrl : null,
      cloudinaryPublicId: "cloudinary" in result ? result.cloudinary.publicId : null,
      filename: file.name,
    });
  }

  try {
    const { withTransaction } = await import("@/lib/server/db");
    await withTransaction(async (tx) => {
      await candidateProfilesRepository.createDocument({
        profileId,
        kind: "national_id",
        storageKey: null,
        originalFilename: nationalIdFile.name,
        mimeType: nationalIdFile.type,
        sizeBytes: nationalIdBytes.byteLength,
        acl: "admin-only",
        cloudinaryPublicId: nationalIdPublicId,
        cloudinaryUrl: nationalIdUrl,
      });
      for (const doc of supportingUploads) {
        await candidateProfilesRepository.createDocument({
          profileId,
          kind: "certificate",
          storageKey: null,
          originalFilename: doc.filename,
          mimeType: "application/octet-stream",
          sizeBytes: 0,
          acl: "admin-only",
          cloudinaryPublicId: doc.cloudinaryPublicId,
          cloudinaryUrl: doc.cloudinaryUrl,
        });
      }
      await verificationsRepository.create(tx, profileId, "national_id", nationalIdPublicId);
      await candidateProfilesRepository.updateStatus(tx, profileId, "pending-verification", "pending");
    });
    revalidatePath("/candidate/verification");
    revalidatePath("/candidate/dashboard");
    log.info("verification.documents.submitted", { profileId, supportingCount: supportingUploads.length });
    return { error: "" };
  } catch (err) {
    log.warn("verification.submit_failed", {
      profileId,
      err: err instanceof Error ? err.message : String(err),
    });
    return { error: "Could not submit documents for verification. Please try again." };
  }
}

export async function updateCandidateProfileAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const limited = await checkRateLimit("updateProfile", 10);
  if (limited) return limited;
  const { getOptionalViewer, getSupabaseUserId } = await import("./queries");
  const viewer = await getOptionalViewer();
  if (!viewer) {
    return { error: "Sign in to update your profile." };
  }
  const supabaseUserId = await getSupabaseUserId();
  if (!supabaseUserId) {
    return { error: "Your account is not yet synchronized." };
  }

  const existing = await candidateProfilesRepository.findByUserId(supabaseUserId);
  if (!existing) {
    return { error: "Profile not found." };
  }

  const name = text(formData, "name").trim();
  const headline = text(formData, "headline").trim();
  const phone = text(formData, "phone").trim();
  const bio = text(formData, "bio").trim();
  const yearsRaw = text(formData, "years");
  const years = yearsRaw ? Math.max(0, Math.min(50, Number(yearsRaw) || existing.years)) : undefined;
  const skillsRaw = text(formData, "skills");
  const skills = skillsRaw ? parseSkills(skillsRaw) : undefined;
  const field = text(formData, "field").trim() || undefined;
  const qualification = text(formData, "qualification").trim() || undefined;
  const availability = text(formData, "availability").trim() || undefined;
  const rateLabel = text(formData, "rateLabel").trim() || undefined;
  const countyId = text(formData, "countyId").trim() || null;
  const industryId = text(formData, "industryId").trim() || null;
  const occupationId = text(formData, "occupationId").trim() || null;
  const detailsRaw = text(formData, "details");
  const detailsParsed = detailsRaw ? safeParseJson<Record<string, unknown>>(detailsRaw) : null;
  const details = detailsParsed && detailsParsed.ok ? detailsParsed.value : undefined;

  try {
    await candidateProfilesRepository.updateDetails(existing.id, {
      name: name || undefined,
      headline: headline || undefined,
      phone: phone || undefined,
      bio: bio || undefined,
      years,
      skills,
      field,
      qualification,
      availability,
      rateLabel,
      countyId: countyId ?? undefined,
      industryId: industryId ?? undefined,
      occupationId: occupationId ?? undefined,
      details,
    });
    revalidatePath("/candidate/profile");
    revalidatePath("/candidate/dashboard");
    log.info("candidate.profile.edit.submitted", { userId: supabaseUserId, profileId: existing.id });
    return { error: "" };
  } catch (err) {
    log.warn("candidate_profile.update_failed", {
      userId: supabaseUserId,
      err: err instanceof Error ? err.message : String(err),
    });
    return { error: "Could not update your profile. Please try again." };
  }
}

export async function beginRegistrationPayment(input: {
  provider: "paypal" | "mpesa";
  phone?: string | null;
}): Promise<{ ok: true; checkoutUrl: string } | { ok: false; error: string }> {
  const limited = await checkRateLimit("beginRegistrationPayment", 10);
  if (limited) return { ok: false, error: limited.error };
  const { getOptionalViewer, getSupabaseUserId } = await import("./queries");
  const viewer = await getOptionalViewer();
  if (!viewer) {
    return { ok: false, error: "Sign in to pay the registration fee." };
  }
  const supabaseUserId = await getSupabaseUserId();
  if (!supabaseUserId) {
    return { ok: false, error: "Your account is not yet synchronized." };
  }
  try {
    const profile = await candidateProfilesRepository.findByUserId(supabaseUserId);
    if (!profile) {
      return { ok: false, error: "Complete your profile first." };
    }
    const result = await registrationPaymentsService.beginPayment({
      candidateUserId: supabaseUserId,
      candidateProfileId: profile.id,
      provider: input.provider,
      phone: input.phone ?? null,
    });
    return { ok: true, checkoutUrl: result.checkoutUrl };
  } catch (err) {
    if (err instanceof DomainError) {
      const messages: Record<string, string> = {
        already_paid: "You have already paid the registration fee.",
        payment_in_progress: "A payment is already in progress. Please complete it first.",
        provider_unavailable: "Payment service is currently unavailable. Please try again later.",
      };
      return { ok: false, error: messages[err.code] ?? "Could not start payment. Please try again." };
    }
    log.warn("candidate.registration.fee.begin_failed", {
      userId: supabaseUserId,
      err: err instanceof Error ? err.message : String(err),
    });
    return { ok: false, error: "Could not start payment. Please try again." };
  }
}

export async function getResumeContentForPrefill(): Promise<
  | { ok: true; resumeDocumentId: string; resumeText: string; resumeFilename: string }
  | { ok: false; reason: "no_resume" | "storage_unavailable" }
> {
  const { getOptionalViewer, getSupabaseUserId } = await import("./queries");
  const viewer = await getOptionalViewer();
  if (!viewer) {
    return { ok: false, reason: "no_resume" };
  }
  const supabaseUserId = await getSupabaseUserId();
  if (!supabaseUserId) {
    return { ok: false, reason: "no_resume" };
  }
  try {
    const profile = await candidateProfilesRepository.findByUserId(supabaseUserId);
    if (!profile) {
      return { ok: false, reason: "no_resume" };
    }
    const resume = await candidateProfilesRepository.findPrimaryResume(profile.id);
    if (!resume) {
      return { ok: false, reason: "no_resume" };
    }
    const resumeText = resume.cloudinary_url ?? resume.original_filename ?? "";
    if (!resumeText) {
      return { ok: false, reason: "storage_unavailable" };
    }
    return {
      ok: true,
      resumeDocumentId: resume.id,
      resumeText,
      resumeFilename: resume.original_filename ?? "resume",
    };
  } catch (err) {
    log.warn("candidate.resume.prefill_failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return { ok: false, reason: "storage_unavailable" };
  }
}

export async function parseResume(file: File): Promise<{
  ok: boolean;
  error?: string;
  fields?: Partial<ApplicationStructuredData>;
}> {
  const limited = await checkRateLimit("parseResume", 5);
  if (limited) return { ok: false, error: limited.error };
  const bytes = Buffer.from(await file.arrayBuffer());
  const validation = validateFile("resume", bytes, file.type, file.name);
  if (!validation.ok) {
    const messages: Record<string, string> = {
      invalid_type: "Upload a PDF resume.",
      too_large: "Resume must be under 5 MB.",
      empty: "The resume file is empty.",
    };
    return { ok: false, error: messages[validation.code] ?? "Invalid resume file." };
  }

  const result = await extractResume(bytes, file.type);
  if (!result.ok) {
    const messages: Record<string, string> = {
      parse_failed: "Could not read the resume. Enter your details manually.",
      unsupported: "Upload a PDF resume.",
      empty: "Could not read the resume. Enter your details manually.",
    };
    return { ok: false, error: messages[result.reason] ?? "Could not read the resume. Enter your details manually." };
  }

  const fields: Partial<ApplicationStructuredData> = {
    personal: {
      fullName: result.fields.fullName,
      email: result.fields.email,
      phone: result.fields.phone,
      location: result.fields.location,
    },
    professional: {
      title: "",
      summary: result.fields.summary,
      skills: result.fields.skills,
      experience: "",
      yearsOfExperience: "",
    },
    education: {
      highestLevel: "",
      institution: "",
      qualification: "",
      graduationYear: "",
      additional: result.fields.education,
    },
  };

  return { ok: true, fields };
}
export async function logCvChoice(input: {
  jobId: string;
  cvChoice: "written" | "prefilled";
  resumeDocumentId?: string | null;
}): Promise<void> {
  try {
    const { getOptionalViewer } = await import("./queries");
    const viewer = await getOptionalViewer();
    if (!viewer) return;
    const limited = await rateLimit(`logCvChoice:${viewer.id}`, 30, 60_000);
    if (!limited.allowed) return;
    if (input.cvChoice === "written") {
      log.info("candidate.application.cv.written", {
        candidateId: viewer.id,
        jobId: input.jobId,
      });
    } else {
      log.info("candidate.application.cv.prefilled", {
        candidateId: viewer.id,
        jobId: input.jobId,
        resumeDocumentId: input.resumeDocumentId ?? null,
      });
    }
  } catch {
    // best-effort telemetry — swallow
  }
}

export async function logPhotoLoadFailed(input: { photoUrl: string }): Promise<void> {
  try {
    const { getOptionalViewer } = await import("./queries");
    const viewer = await getOptionalViewer();
    if (!viewer) return;
    const limited = await rateLimit(`logPhoto:${viewer.id}`, 10, 60_000);
    if (!limited.allowed) return;
    log.info("candidate.photo.load_failed", {
      candidateId: viewer.id,
      photoUrl: input.photoUrl,
    });
  } catch {
    // best-effort telemetry — swallow
  }
}

export async function logSurfaceRemoved(input: {
  surface: "verification" | "packages";
}): Promise<void> {
  try {
    const { getOptionalViewer } = await import("./queries");
    const viewer = await getOptionalViewer();
    if (!viewer) return;
    const { getPool } = await import("@/lib/server/db");
    const action = `surface.removed.${input.surface}`;
    const existing = await (
      await getPool()
    ).query(
      "SELECT 1 FROM audit_log WHERE action = $1 AND actor_type = 'system' LIMIT 1",
      [action],
    );
    if (existing.length > 0) return;
    await (
      await getPool()
    ).query(
      "INSERT INTO audit_log (id, actor_type, actor_id, action, entity_type, entity_id, metadata, created_at) VALUES (gen_random_uuid(), 'system', 'system', $1, 'configuration', $2, $3, now()) ON CONFLICT DO NOTHING",
      [action, input.surface, JSON.stringify({ convertedAt: new Date().toISOString() })],
    );
    log.info(`candidate.${input.surface}.surface.removed`, {
      surface: input.surface,
      convertedAt: new Date().toISOString(),
    });
  } catch {
    // best-effort telemetry — swallow
  }
}
