"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { counties, fieldBelongs, isCategory, qualifications } from "./catalog";
import { t } from "@/lib/messages";
import { isPlan, isProvider, normalizeKenyaPhone, providerMode } from "./payments";
import { clearSession, setSession } from "./session";
import { dashboardPath, isAccount } from "./accounts";
import { parseCandidateDetails, parseEmployerDetails } from "./onboarding";
import { marketplace } from "./store";
import type { ProfileInput, Role } from "./types";

export type ActionState = { error: string; notice?: string };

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
  redirect(`/auth/${accountValue}/continue`);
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

export async function completeCandidateOnboarding(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { getViewer } = await import("./queries");
  const viewer = await getViewer();
  if (!viewer) {
    return { error: t("profile.signIn") };
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text(formData, "details"));
  } catch {
    return { error: "Profile details are missing." };
  }
  const parsed = parseCandidateDetails(raw);
  if (!parsed.ok) {
    return { error: parsed.error };
  }
  const photoFile = filePart(formData.get("photo"));
  const resumeFile = filePart(formData.get("resume"));
  const saved = await marketplace.publishCandidate(viewer.id, {
    name: text(formData, "name"),
    headline: text(formData, "headline"),
    category: text(formData, "category"),
    field: text(formData, "field"),
    qualification: text(formData, "qualification"),
    county: text(formData, "county"),
    years: text(formData, "years"),
    rateLabel: text(formData, "rateLabel"),
    bio: text(formData, "bio"),
    skills: parsed.details.skillRecords.map((skill) => skill.label).join(", "),
    phone: text(formData, "phone"),
    email: text(formData, "email"),
    photo: photoFile ? { bytes: Buffer.from(await photoFile.arrayBuffer()), mime: photoFile.type } : null,
    resume: resumeFile ? { bytes: Buffer.from(await resumeFile.arrayBuffer()), mime: resumeFile.type, filename: resumeFile.name } : null,
    details: parsed.details,
  });
  if (!saved.ok) {
    return { error: saved.message };
  }
  redirect("/candidate/dashboard");
}

export async function saveCandidateDraft(formData: FormData) {
  const { getViewer } = await import("./queries");
  const viewer = await getViewer();
  if (!viewer) {
    return { error: t("profile.signIn") };
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text(formData, "details"));
  } catch {
    return { error: "Profile details are missing." };
  }
  const parsed = parseCandidateDetails(raw);
  if (!parsed.ok) {
    return { error: parsed.error };
  }
  const saved = await marketplace.saveCandidateDraft(viewer.id, parsed.details);
  if (!saved.ok) {
    return { error: "The draft could not be saved." };
  }
  return { error: "", notice: "Draft saved. It is not public yet." };
}

export async function completeEmployerOnboarding(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { getViewer } = await import("./queries");
  const viewer = await getViewer();
  if (!viewer) {
    return { error: t("jobs.signIn") };
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text(formData, "details"));
  } catch {
    return { error: "Company details are missing." };
  }
  const existing = await marketplace.employerProfile(viewer.id);
  const parsed = parseEmployerDetails(raw, existing?.details.logoFile ?? null);
  if (!parsed.ok) {
    return { error: parsed.error };
  }
  const logo = filePart(formData.get("logo"));
  const saved = await marketplace.publishEmployer(viewer.id, {
    organization: text(formData, "organization"),
    county: text(formData, "county"),
    about: text(formData, "about"),
    details: parsed.details,
    logo: logo ? { bytes: Buffer.from(await logo.arrayBuffer()), mime: logo.type } : null,
  });
  if (!saved.ok) {
    return { error: saved.message };
  }
  redirect("/employer/dashboard");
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
    rateLabel: text(formData, "rateLabel"),
    bio: text(formData, "bio"),
    skills: text(formData, "skills"),
    phone: text(formData, "phone"),
    email: text(formData, "email"),
    photo: photoFile ? { bytes: Buffer.from(await photoFile.arrayBuffer()), mime: photoFile.type } : null,
    resume: resumeFile
      ? { bytes: Buffer.from(await resumeFile.arrayBuffer()), mime: resumeFile.type, filename: resumeFile.name }
      : null,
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
    redirect("/packages?error=plan");
  }
  const phone = providerValue === "mpesa" ? normalizeKenyaPhone(text(formData, "phone")) : "";
  if (providerValue === "mpesa" && !phone) {
    redirect("/packages?error=phone");
  }
  const started = await marketplace.startPayment(
    viewer,
    { plan: planValue, provider: providerValue, phone: phone || "" },
    providerMode(providerValue),
    await requestOrigin(),
  );
  if (!started.ok) {
    redirect(`/packages?error=${started.code}`);
  }
  redirect(started.payment.checkoutUrl ?? `/checkout/${started.payment.id}`);
}

export async function completeSandbox(formData: FormData) {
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
  redirect("/packages?subscribed=1");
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

export async function postJob(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { getViewer } = await import("./queries");
  const viewer = await getViewer();
  if (!viewer) {
    return { error: t("jobs.signIn") };
  }
  const title = text(formData, "title").trim();
  const description = text(formData, "description").trim();
  const category = text(formData, "category");
  const field = text(formData, "field");
  const qualification = text(formData, "qualification");
  const county = text(formData, "county");
  if (!isCategory(category) || !fieldBelongs(category, field) || title.length < 4 || description.length < 20) {
    return { error: t("jobs.invalid") };
  }
  if (!qualifications.includes(qualification as (typeof qualifications)[number]) || !counties.includes(county)) {
    return { error: t("jobs.invalid") };
  }
  const saved = await marketplace.addJob(viewer, {
    title,
    description,
    category,
    field,
    qualification,
    county,
  });
  if (!saved.ok) {
    return { error: t("jobs.employersOnly") };
  }
  redirect("/jobs?posted=1");
}
