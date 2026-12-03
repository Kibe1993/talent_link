"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { counties, fieldBelongs, isCategory, qualifications } from "./catalog";
import { apiUrl } from "@/lib/api";
import { t } from "@/lib/messages";
import { isPlan, isProvider, normalizeKenyaPhone, providerMode } from "./payments";
import { clearSession, setSession } from "./session";
import { dashboardPath, isAccount } from "./accounts";
import { employmentTypes } from "./types";
import { marketplace } from "./store";
import { emptyCandidateDetails, parseCandidateDetails, parseEmployerDetails } from "./onboarding";
import { employerProfilesRepository } from "@/lib/server/repositories/employer-profiles.repository";
import { syncRoleMetadataBestEffort } from "@/lib/server/clerk";
import { clerkConfigured } from "@/lib/config";
import type { CandidateDetails, ProfileInput, Role } from "./types";

export type ActionState = { error: string };

function text(formData: FormData, key: string) {
  return String(formData.get(key) ?? "");
}

function filePart(value: FormDataEntryValue | null) {
  if (!value || typeof value === "string" || value.size === 0) {
    return null;
  }
  return value;
}

export async function signIn(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const accountValue = text(formData, "account");
  if (!isAccount(accountValue)) {
    return { error: t("auth.invalid") };
  }
  const user = await marketplace.login(text(formData, "email"), text(formData, "password"));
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
  const roleValue = text(formData, "role");
  const role: Role | null = roleValue === "employer" || roleValue === "candidate" ? roleValue : null;
  const name = text(formData, "name").trim();
  const email = text(formData, "email").trim();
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
  const { getViewer } = await import("./queries");
  const viewer = await getViewer();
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
  const { getViewer } = await import("./queries");
  const viewer = await getViewer();
  if (!viewer) {
    redirect(`/sign-in/${accountValue}`);
  }
  const resolved = await marketplace.resolveAccount(viewer.id, accountValue);
  if (!resolved.ok) {
    redirect(`/sign-in/${accountValue}?missing=1`);
  }
  redirect(dashboardPath(accountValue));
}

export async function signOut() {
  await clearSession();
  redirect("/");
}

export async function saveProfile(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { getViewer } = await import("./queries");
  const viewer = await getViewer();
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
  const { getViewer } = await import("./queries");
  const viewer = await getViewer();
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
  const { getViewer } = await import("./queries");
  const viewer = await getViewer();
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
  const { getViewer } = await import("./queries");
  const viewer = await getViewer();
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
  const { getViewer } = await import("./queries");
  const viewer = await getViewer();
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
  redirect("/employer/dashboard?saved=1");
}

export async function setCandidateSaved(formData: FormData) {
  const { getViewer } = await import("./queries");
  const viewer = await getViewer();
  if (!viewer) {
    redirect("/sign-in/employer");
  }
  const candidateId = text(formData, "candidateId");
  const saved = text(formData, "saved") === "true";
  const result = await marketplace.setSavedCandidate(viewer, candidateId, saved);
  const rawReturnTo = text(formData, "returnTo");
  const returnTo = /^\/(hire|employer\/saved|employer\/candidates\/[a-z0-9-]+)(\?.*)?$/.test(rawReturnTo) ? rawReturnTo : "/hire";
  const separator = returnTo.includes("?") ? "&" : "?";
  redirect(`${returnTo}${separator}${result.ok ? "saved" : "saveError"}=${saved ? "1" : "0"}`);
}

export async function postJob(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { getViewer } = await import("./queries");
  let viewer = await getViewer();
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
    } catch {}
  }
  if (!viewer) {
    return { error: t("jobs.signIn") };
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
  const { getViewer } = await import("./queries");
  const viewer = await getViewer();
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
  const { getViewer } = await import("./queries");
  const viewer = await getViewer();
  if (!viewer) redirect("/sign-in/employer");
  const status = text(formData, "status");
  const applicationId = text(formData, "applicationId");
  const jobId = text(formData, "jobId");
  if (status !== "reviewed" && status !== "declined") redirect("/employer/dashboard");
  await marketplace.reviewApplication(viewer, applicationId, status);
  redirect(`/employer/jobs/${encodeURIComponent(jobId)}/applications?updated=1`);
}
export async function completeCandidateOnboarding(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { getViewer } = await import("./queries");
  const viewer = await getViewer();
  if (!viewer) {
    return { error: t("profile.signIn") };
  }
  const detailsRaw = formData.get("details");
  const parsed = parseCandidateDetails(typeof detailsRaw === "string" ? JSON.parse(detailsRaw) : null);
  if (!parsed.ok) {
    return { error: parsed.error };
  }
  const photoFile = filePart(formData.get("photo"));
  const resumeFile = filePart(formData.get("resume"));
  const result = await marketplace.publishCandidate(viewer.id, {
    name: text(formData, "name"),
    headline: text(formData, "headline"),
    category: text(formData, "category"),
    field: text(formData, "field"),
    qualification: text(formData, "qualification"),
    county: text(formData, "county"),
    years: text(formData, "years"),
    rateLabel: text(formData, "rateLabel"),
    bio: text(formData, "bio"),
    skills: text(formData, "skills"),
    phone: text(formData, "phone"),
    email: text(formData, "email"),
    photo: photoFile ? { bytes: Buffer.from(await photoFile.arrayBuffer()), mime: photoFile.type } : null,
    resume: resumeFile ? { bytes: Buffer.from(await resumeFile.arrayBuffer()), mime: resumeFile.type, filename: resumeFile.name } : null,
    details: parsed.details,
  });
  if (!result.ok) {
    const messages: Record<string, string> = {
      forbidden: t("profile.candidatesOnly"),
      required: "Add your name, a headline, a short professional summary, a phone number, county, profession, and at least one skill.",
      invalid: t("profile.invalid"),
      photo: t("profile.photoType"),
      resume: t("profile.resumeType"),
    };
    return { error: messages[result.code] ?? t("profile.invalid") };
  }
  if (clerkConfigured) {
    try {
      const { auth } = await import("@clerk/nextjs/server");
      const { userId } = await auth();
      if (userId) await syncRoleMetadataBestEffort(userId, "candidate");
    } catch {}
  }
  redirect(`/talent/${result.id}?saved=1`);
}

export async function saveCandidateDraft(formData: FormData): Promise<{ error?: string; notice?: string }> {
  const { getViewer } = await import("./queries");
  const viewer = await getViewer();
  if (!viewer) {
    return { error: t("profile.signIn") };
  }
  const detailsRaw = formData.get("details");
  const parsed = parseCandidateDetails(typeof detailsRaw === "string" ? JSON.parse(detailsRaw) : null);
  if (!parsed.ok) {
    return { error: parsed.error };
  }
  const existing = await marketplace.candidateDraft(viewer.id);
  const merged: CandidateDetails = { ...emptyCandidateDetails(), ...(existing ?? {}), ...parsed.details };
  await marketplace.saveCandidateDraft(viewer.id, merged);
  return { notice: "Draft saved." };
}

export async function completeEmployerOnboarding(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { getViewer } = await import("./queries");
  const viewer = await getViewer();
  if (!viewer) {
    return { error: t("auth.signInTitle") };
  }
  const detailsRaw = formData.get("details");
  const previousProfile = await marketplace.employerProfile(viewer.id);
  const parsed = parseEmployerDetails(typeof detailsRaw === "string" ? JSON.parse(detailsRaw) : null, previousProfile?.details?.logoFile ?? null);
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
  try {
    await employerProfilesRepository.upsert(null, {
      userId: viewer.id,
      countyId: null,
      industryId: null,
      organization: text(formData, "organization"),
      about: text(formData, "about"),
      businessEmail: viewer.email,
      contactName: parsed.details.contactName,
      contactTitle: parsed.details.contactTitle,
      contactPhone: parsed.details.contactPhone,
      businessLocation: parsed.details.address || parsed.details.town,
      website: parsed.details.website,
      details: parsed.details as unknown as Record<string, unknown>,
    });
  } catch {
    // Supabase write is best-effort; file store is authoritative for onboarding.
  }
  if (clerkConfigured) {
    try {
      const { auth } = await import("@clerk/nextjs/server");
      const { userId } = await auth();
      if (userId) await syncRoleMetadataBestEffort(userId, "employer");
    } catch {}
  }
  redirect("/employer/dashboard?saved=1");
}
const EVENT_RECORD_TIMEOUT_MS = 2_000;

async function postEvent(path: string, body: Record<string, unknown>): Promise<void> {
  try {
    const { auth } = await import("@clerk/nextjs/server");
    const session = await auth();
    if (!session?.userId) {
      return;
    }
    const token = await session.getToken();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), EVENT_RECORD_TIMEOUT_MS);
    await fetch(apiUrl(path), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    clearTimeout(timeout);
  } catch (err) {
    console.error("event.record_failed", path, err);
  }
}

export async function recordProfileView(candidateId: string): Promise<void> {
  await postEvent("/v1/events/profile-view", { candidateId });
}

export async function recordSearchEvent(
  query: string,
  filters: Record<string, unknown>,
  resultCount: number,
): Promise<void> {
  await postEvent("/v1/events/search", { query, filters, resultCount });
}
export type SendMessageResult =
  | { ok: true; messageId: string }
  | { ok: false; code: "candidate_not_unlocked" | "no_active_entitlement" | "invalid" | "server" };

export async function sendMessage(candidateId: string, subject: string, body: string): Promise<SendMessageResult> {
  try {
    const { auth } = await import("@clerk/nextjs/server");
    const session = await auth();
    if (!session?.userId) {
      return { ok: false, code: "server" };
    }
    const token = await session.getToken();
    const resp = await fetch(apiUrl("/v1/messages"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ candidateId, subject, body }),
    });
    if (resp.status === 201) {
      const data = await resp.json();
      return { ok: true, messageId: data.id as string };
    }
    if (resp.status === 403) {
      const problem = await resp.json().catch(() => null);
      const code = problem?.code ?? "candidate_not_unlocked";
      return { ok: false, code: code === "no_active_entitlement" ? "no_active_entitlement" : "candidate_not_unlocked" };
    }
    if (resp.status === 400) {
      return { ok: false, code: "invalid" };
    }
    return { ok: false, code: "server" };
  } catch {
    return { ok: false, code: "server" };
  }
}

export async function markMessageAsRead(messageId: string): Promise<void> {
  try {
    const { auth } = await import("@clerk/nextjs/server");
    const session = await auth();
    if (!session?.userId) {
      return;
    }
    const token = await session.getToken();
    await fetch(apiUrl(`/v1/messages/${messageId}/read`), {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
  } catch (err) {
    console.error("message.mark_read_failed", err);
  }
}
