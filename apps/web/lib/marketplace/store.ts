import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { counties, fieldBelongs, isCategory, qualifications, rateLabels } from "./catalog";
import { hashPassword, verifyPassword } from "./passwords";
import { filterProfiles } from "./search";
import { buildSeed } from "./seed";
import { migrateUser, sessionFrom } from "./accounts";
import { candidateEssentials, emptyCandidateDetails, emptyEmployerDetails } from "./onboarding";
import type {
  CandidateDetails,
  Database,
  EmployerDetails,
  Job,
  PlanId,
  Profile,
  ProfileInput,
  Role,
  SessionUser,
  StoreCode,
  TalentQuery,
  Testimony,
  Viewer,
  Payment,
  PaymentProvider,
} from "./types";
import { planAmounts, settle, subscriptionExpiry, subscriptionIsActive } from "./payments";
import { createLiveCheckout } from "./providers";
import { inspectUpload } from "./uploads";

const locks = new Map<string, Promise<unknown>>();

function withLock<T>(root: string, fn: () => Promise<T>) {
  const previous = locks.get(root) ?? Promise.resolve();
  const run = previous.then(fn, fn);
  locks.set(
    root,
    run.then(
      () => undefined,
      () => undefined,
    ),
  );
  return run;
}

async function load(root: string): Promise<Database> {
  const file = path.join(root, "store.json");
  try {
    return normalize(JSON.parse(await readFile(file, "utf8")) as Database);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== "ENOENT") {
      throw error;
    }
    const seeded = await buildSeed(root);
    await persist(root, seeded);
    return seeded;
  }
}

async function persist(root: string, db: Database) {
  await mkdir(root, { recursive: true });
  const file = path.join(root, "store.json");
  const temp = `${file}.tmp`;
  await writeFile(temp, JSON.stringify(db, null, 2));
  await rm(file, { force: true });
  await rename(temp, file);
}

function sessionUser(user: Database["users"][number]): SessionUser {
  return sessionFrom(user);
}

function normalize(db: Database): Database {
  if (!Array.isArray(db.payments)) {
    db.payments = [];
  }
  if (!Array.isArray(db.employerProfiles)) {
    db.employerProfiles = [];
  }
  for (const user of db.users) {
    migrateUser(user);
  }
  for (const profile of db.profiles) {
    if (!profile.details) {
      profile.details = emptyCandidateDetails();
    }
  }
  for (const profile of db.employerProfiles) {
    if (!profile.details) {
      profile.details = emptyEmployerDetails();
    }
  }
  for (const subscription of db.subscriptions) {
    if (!subscription.id) {
      subscription.id = randomUUID();
    }
    if (!subscription.expiresAt && subscription.startedAt) {
      subscription.expiresAt = subscriptionExpiry(subscription.startedAt, subscription.plan);
    }
    if (subscription.cancelledAt === undefined) {
      subscription.cancelledAt = null;
    }
  }
  return db;
}

function toViewer(user: Database["users"][number], db: Database, now = Date.now()): Viewer {
  const mine = db.subscriptions.filter((item) => item.userId === user.id);
  const live = mine.find((item) => subscriptionIsActive(item, now)) ?? null;
  return {
    ...sessionUser(user),
    subscribed: Boolean(live),
    plan: live?.plan ?? null,
    subscriptionExpiresAt: live?.expiresAt ?? null,
  };
}

function activate(db: Database, payment: Database["payments"][number], when: string) {
  if (db.subscriptions.some((item) => item.paymentId === payment.id)) {
    return;
  }
  const nowMs = new Date(when).getTime();
  const current = db.subscriptions.find((item) => item.userId === payment.userId && subscriptionIsActive(item, nowMs));
  const base = current?.expiresAt && new Date(current.expiresAt).getTime() > nowMs ? current.expiresAt : when;
  if (current) {
    current.status = "cancelled";
    current.cancelledAt = when;
  }
  db.subscriptions.push({
    id: randomUUID(),
    userId: payment.userId,
    plan: payment.plan,
    status: "active",
    provider: payment.provider,
    paymentId: payment.id,
    startedAt: when,
    expiresAt: subscriptionExpiry(base, payment.plan),
    cancelledAt: null,
  });
}

function emailOk(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function validateProfile(input: ProfileInput): StoreCode | null {
  const name = input.name.trim();
  const headline = input.headline.trim();
  const bio = input.bio.trim();
  const phone = input.phone.trim();
  const email = input.email.trim();
  if (!name || !headline || !bio || !phone || !email) {
    return "required";
  }
  if (name.length > 80 || headline.length > 140 || bio.length > 2000) {
    return "invalid";
  }
  if (!isCategory(input.category) || !fieldBelongs(input.category, input.field)) {
    return "invalid";
  }
  if (!qualifications.includes(input.qualification as (typeof qualifications)[number])) {
    return "invalid";
  }
  if (!counties.includes(input.county) || !rateLabels.includes(input.rateLabel as (typeof rateLabels)[number])) {
    return "invalid";
  }
  const years = Number(input.years);
  if (!Number.isInteger(years) || years < 0 || years > 60) {
    return "invalid";
  }
  if (!emailOk(email) || phone.replace(/\D/g, "").length < 9) {
    return "invalid";
  }
  return null;
}

export function openMarketplace(root: string) {
  return {
    async viewer(userId: string): Promise<Viewer | null> {
      return withLock(root, async () => {
        const db = await load(root);
        const user = db.users.find((item) => item.id === userId);
        if (!user) {
          return null;
        }
        return toViewer(user, db);
      });
    },

    async register(input: { name: string; email: string; password: string; role: Role }) {
      return withLock(root, async () => {
        const db = await load(root);
        const email = input.email.trim().toLowerCase();
        if (db.users.some((user) => user.email === email)) {
          return { ok: false as const, code: "email" as const };
        }
        const createdAt = new Date().toISOString();
        const user = {
          id: randomUUID(),
          email,
          name: input.name.trim(),
          passwordHash: await hashPassword(input.password),
          role: input.role,
          createdAt,
          memberships: [{ id: randomUUID(), accountType: input.role, status: "active" as const, createdAt }],
          activeAccount: input.role,
          accountReview: false,
        };
        db.users.push(user);
        await persist(root, db);
        return { ok: true as const, user: sessionUser(user) };
      });
    },

    async login(email: string, password: string) {
      return withLock(root, async () => {
        const db = await load(root);
        const user = db.users.find((item) => item.email === email.trim().toLowerCase());
        if (!user || !(await verifyPassword(password, user.passwordHash))) {
          return null;
        }
        return sessionUser(user);
      });
    },

    async syncClerk(input: { clerkId: string; email: string; name: string }): Promise<Viewer | null> {
      return withLock(root, async () => {
        const db = await load(root);
        const email = input.email.trim().toLowerCase();
        if (!emailOk(email) || !input.clerkId) {
          return null;
        }
        let user = db.users.find((item) => item.clerkId === input.clerkId);
        if (!user) {
          user = db.users.find((item) => item.email === email);
        }
        if (!user) {
          user = {
            id: randomUUID(),
            email,
            name: input.name.trim() || email,
            passwordHash: "clerk",
            role: "candidate",
            clerkId: input.clerkId,
            createdAt: new Date().toISOString(),
            memberships: [],
            activeAccount: null,
            accountReview: false,
          };
          db.users.push(user);
          await persist(root, db);
        } else if (user.clerkId !== input.clerkId || user.email !== email || (input.name.trim() && user.name !== input.name.trim())) {
          user.clerkId = input.clerkId;
          user.email = email;
          if (input.name.trim()) {
            user.name = input.name.trim();
          }
          await persist(root, db);
        }
        return toViewer(user, db);
      });
    },

    async activateMembership(userId: string, account: Role) {
      return withLock(root, async () => {
        const db = await load(root);
        const user = db.users.find((item) => item.id === userId);
        if (!user || (account !== "candidate" && account !== "employer")) {
          return { ok: false as const, code: "forbidden" as const };
        }
        const when = new Date().toISOString();
        const existing = user.memberships.find((item) => item.accountType === account);
        if (existing) {
          existing.status = "active";
        } else {
          user.memberships.push({ id: randomUUID(), accountType: account, status: "active", createdAt: when });
        }
        user.activeAccount = account;
        user.role = account;
        user.accountReview = false;
        await persist(root, db);
        return { ok: true as const, user: toViewer(user, db) };
      });
    },

    async resolveAccount(userId: string, account: Role) {
      return withLock(root, async () => {
        const db = await load(root);
        const user = db.users.find((item) => item.id === userId);
        const membership = user?.memberships.find((item) => item.accountType === account && item.status === "active");
        if (!user || !membership) {
          return { ok: false as const, code: "missing" as const };
        }
        user.activeAccount = account;
        user.role = account;
        await persist(root, db);
        return { ok: true as const, user: toViewer(user, db) };
      });
    },

    async search(query: TalentQuery) {
      return withLock(root, async () => {
        const db = await load(root);
        return filterProfiles(db.profiles, query);
      });
    },

    async profile(id: string) {
      return withLock(root, async () => {
        const db = await load(root);
        return db.profiles.find((item) => item.id === id) ?? null;
      });
    },

    async profileForUser(userId: string) {
      return withLock(root, async () => {
        const db = await load(root);
        return db.profiles.find((item) => item.userId === userId) ?? null;
      });
    },

    async saveProfile(user: SessionUser, input: ProfileInput) {
      return withLock(root, async () => {
        const db = await load(root);
        const account = db.users.find((item) => item.id === user.id);
        if (!account || account.activeAccount !== "candidate" || !account.memberships.some((item) => item.accountType === "candidate" && item.status === "active")) {
          return { ok: false as const, code: "forbidden" as const };
        }
        const invalid = validateProfile(input);
        if (invalid) {
          return { ok: false as const, code: invalid };
        }
        let photo: { bytes: Buffer; ext: string } | null = null;
        if (input.photo) {
          const inspected = inspectUpload(input.photo.bytes, input.photo.mime, "photo");
          if (!inspected.ok) {
            return { ok: false as const, code: "photo" as const };
          }
          photo = { bytes: input.photo.bytes, ext: inspected.ext };
        }
        let resume: { bytes: Buffer; filename: string } | null = null;
        if (input.resume) {
          const inspected = inspectUpload(input.resume.bytes, input.resume.mime, "resume");
          if (!inspected.ok) {
            return { ok: false as const, code: "resume" as const };
          }
          resume = { bytes: input.resume.bytes, filename: input.resume.filename };
        }

        const current = db.profiles.find((item) => item.userId === user.id);
        const id = current?.id ?? randomUUID();
        const uploads = path.join(root, "uploads");
        await mkdir(uploads, { recursive: true });

        let photoFile = current?.photoFile ?? null;
        if (photo) {
          if (photoFile) {
            await rm(path.join(uploads, photoFile), { force: true });
          }
          photoFile = `${id}-photo.${photo.ext}`;
          await writeFile(path.join(uploads, photoFile), photo.bytes);
        }

        let resumeFile = current?.resumeFile ?? null;
        let resumeName = current?.resumeName ?? null;
        if (resume) {
          if (resumeFile) {
            await rm(path.join(uploads, resumeFile), { force: true });
          }
          resumeFile = `${id}-resume.pdf`;
          resumeName = path.basename(resume.filename).replace(/[^\w.\- ]/g, "") || "resume.pdf";
          await writeFile(path.join(uploads, resumeFile), resume.bytes);
        }

        const next: Profile = {
          id,
          userId: user.id,
          name: input.name.trim(),
          headline: input.headline.trim(),
          category: input.category as Profile["category"],
          field: input.field,
          qualification: input.qualification,
          county: input.county,
          years: Number(input.years),
          rateLabel: input.rateLabel,
          bio: input.bio.trim(),
          skills: input.skills
            .split(",")
            .map((skill) => skill.trim())
            .filter(Boolean)
            .slice(0, 12),
          phone: input.phone.trim(),
          email: input.email.trim(),
          photoFile,
          resumeFile,
          resumeName,
          details: input.details ?? current?.details ?? emptyCandidateDetails(),
        };
        if (input.details) {
          next.skills = input.details.skillRecords.map((skill) => skill.label).slice(0, 40);
        }

        if (current) {
          Object.assign(current, next);
        } else {
          db.profiles.push(next);
        }
        account.name = next.name;
        await persist(root, db);
        return { ok: true as const, id };
      });
    },

    async startPayment(
      user: SessionUser,
      input: { plan: PlanId; provider: PaymentProvider; phone: string },
      mode: "sandbox" | "live",
      origin: string,
    ) {
      return withLock(root, async () => {
        const db = await load(root);
        const account = db.users.find((item) => item.id === user.id);
        if (!account || account.activeAccount !== "employer" || !account.memberships.some((item) => item.accountType === "employer" && item.status === "active")) {
          return { ok: false as const, code: "forbidden" as const };
        }
        const phone = input.provider === "mpesa" ? input.phone : null;
        const id = randomUUID();
        let providerRef: string | null = null;
        let checkoutUrl = `${origin}/checkout/${id}`;
        if (mode === "live") {
          const live = await createLiveCheckout({
            provider: input.provider,
            amount: planAmounts[input.plan],
            phone,
            paymentId: id,
            origin,
          });
          if (!live.ok) {
            return { ok: false as const, code: "provider" as const };
          }
          providerRef = live.providerRef;
          checkoutUrl = live.checkoutUrl;
        }
        const payment: Payment = {
          id,
          userId: user.id,
          plan: input.plan,
          provider: input.provider,
          amount: planAmounts[input.plan],
          currency: "KES",
          phone,
          status: "pending",
          providerRef,
          checkoutUrl,
          createdAt: new Date().toISOString(),
          paidAt: null,
        };
        db.payments.push(payment);
        await persist(root, db);
        return { ok: true as const, payment };
      });
    },

    async payment(id: string) {
      return withLock(root, async () => {
        const db = await load(root);
        return db.payments.find((item) => item.id === id) ?? null;
      });
    },

    async completeSandbox(user: SessionUser, paymentId: string) {
      return withLock(root, async () => {
        const db = await load(root);
        const payment = db.payments.find((item) => item.id === paymentId);
        if (!payment || payment.userId !== user.id) {
          return { ok: false as const, code: "forbidden" as const };
        }
        if (payment.providerRef && !payment.providerRef.startsWith("sandbox-")) {
          return { ok: false as const, code: "live" as const };
        }
        if (payment.status !== "paid") {
          payment.providerRef = `sandbox-${payment.id}`;
          const settled = settle(payment, "approved", new Date().toISOString());
          Object.assign(payment, settled);
          if (settled.status === "paid" && settled.paidAt) {
            activate(db, payment, settled.paidAt);
          }
          await persist(root, db);
        }
        return { ok: true as const, payment };
      });
    },

    async applyProviderResult(providerRef: string, result: "approved" | "declined") {
      return withLock(root, async () => {
        const db = await load(root);
        const payment = db.payments.find((item) => item.providerRef === providerRef);
        if (!payment) {
          return { ok: false as const, code: "missing" as const };
        }
        const settled = settle(payment, result, new Date().toISOString());
        Object.assign(payment, settled);
        if (settled.status === "paid" && settled.paidAt) {
          activate(db, payment, settled.paidAt);
        }
        await persist(root, db);
        return { ok: true as const, payment };
      });
    },

    async testimonies() {
      return withLock(root, async () => {
        const db = await load(root);
        return db.testimonies;
      });
    },

    async addTestimony(input: Omit<Testimony, "id" | "createdAt">) {
      return withLock(root, async () => {
        const db = await load(root);
        db.testimonies.push({
          ...input,
          id: randomUUID(),
          createdAt: new Date().toISOString(),
        });
        await persist(root, db);
      });
    },

    async addMessage(input: { name: string; email: string; message: string }) {
      return withLock(root, async () => {
        const db = await load(root);
        db.messages.push({
          id: randomUUID(),
          name: input.name.trim(),
          email: input.email.trim(),
          message: input.message.trim(),
          createdAt: new Date().toISOString(),
        });
        await persist(root, db);
      });
    },

    async jobs() {
      return withLock(root, async () => {
        const db = await load(root);
        return [...db.jobs].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      });
    },

    async addJob(user: SessionUser, input: Omit<Job, "id" | "employerId" | "employerName" | "createdAt">) {
      return withLock(root, async () => {
        const db = await load(root);
        const account = db.users.find((item) => item.id === user.id);
        if (!account || account.activeAccount !== "employer" || !account.memberships.some((item) => item.accountType === "employer" && item.status === "active")) {
          return { ok: false as const, code: "forbidden" as const };
        }
        db.jobs.push({
          ...input,
          id: randomUUID(),
          employerId: user.id,
          employerName: user.name,
          createdAt: new Date().toISOString(),
        });
        await persist(root, db);
        return { ok: true as const };
      });
    },

    async paymentsFor(userId: string) {
      return withLock(root, async () => {
        const db = await load(root);
        return db.payments.filter((item) => item.userId === userId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      });
    },

    async employerProfile(userId: string) {
      return withLock(root, async () => {
        const db = await load(root);
        return db.employerProfiles.find((item) => item.userId === userId) ?? null;
      });
    },

    async saveEmployerProfile(user: SessionUser, input: { organization: string; county: string; about: string }) {
      return withLock(root, async () => {
        const db = await load(root);
        const account = db.users.find((item) => item.id === user.id);
        if (!account || account.activeAccount !== "employer" || !account.memberships.some((item) => item.accountType === "employer" && item.status === "active")) {
          return { ok: false as const, code: "forbidden" as const };
        }
        const organization = input.organization.trim();
        const about = input.about.trim();
        if (organization.length < 2 || organization.length > 120 || about.length > 1000 || !counties.includes(input.county)) {
          return { ok: false as const, code: "invalid" as const };
        }
        const current = db.employerProfiles.find((item) => item.userId === user.id);
        const details = current?.details ?? emptyEmployerDetails();
        if (current) {
          current.organization = organization;
          current.county = input.county;
          current.about = about;
          current.details = details;
        } else {
          db.employerProfiles.push({ userId: user.id, organization, county: input.county, about, details });
        }
        await persist(root, db);
        return { ok: true as const };
      });
    },

    async candidateDraft(userId: string) {
      return withLock(root, async () => {
        const db = await load(root);
        return db.users.find((item) => item.id === userId)?.candidateDraft ?? null;
      });
    },

    async saveCandidateDraft(userId: string, details: CandidateDetails) {
      return withLock(root, async () => {
        const db = await load(root);
        const user = db.users.find((item) => item.id === userId);
        if (!user) {
          return { ok: false as const };
        }
        user.candidateDraft = details;
        await persist(root, db);
        return { ok: true as const };
      });
    },

    async publishCandidate(userId: string, input: ProfileInput) {
      return withLock(root, async () => {
        const db = await load(root);
        const account = db.users.find((item) => item.id === userId);
        if (!account || !input.details) {
          return { ok: false as const, code: "forbidden" as const, message: "The profile could not be saved." };
        }
        const essential = candidateEssentials({
          name: input.name,
          headline: input.headline,
          phone: input.phone,
          county: input.county,
          field: input.field,
          bio: input.bio,
          details: input.details,
        });
        if (essential) {
          return { ok: false as const, code: "invalid" as const, message: essential };
        }
        const invalid = validateProfile(input);
        if (invalid) {
          return { ok: false as const, code: invalid, message: "Check the profile fields and try again." };
        }
        let photo: { bytes: Buffer; ext: string } | null = null;
        if (input.photo) {
          const inspected = inspectUpload(input.photo.bytes, input.photo.mime, "photo");
          if (!inspected.ok) {
            return { ok: false as const, code: "photo" as const, message: "Use a JPEG, PNG, or WebP photo." };
          }
          photo = { bytes: input.photo.bytes, ext: inspected.ext };
        }
        let resume: { bytes: Buffer; filename: string } | null = null;
        if (input.resume) {
          const inspected = inspectUpload(input.resume.bytes, input.resume.mime, "resume");
          if (!inspected.ok) {
            return { ok: false as const, code: "resume" as const, message: "The resume must be a PDF." };
          }
          resume = { bytes: input.resume.bytes, filename: input.resume.filename };
        }
        const when = new Date().toISOString();
        const membership = account.memberships.find((item) => item.accountType === "candidate");
        if (membership) {
          membership.status = "active";
        } else {
          account.memberships.push({ id: randomUUID(), accountType: "candidate", status: "active", createdAt: when });
        }
        account.activeAccount = "candidate";
        account.role = "candidate";
        account.accountReview = false;
        account.candidateDraft = null;
        const current = db.profiles.find((item) => item.userId === account.id);
        const id = current?.id ?? randomUUID();
        const uploads = path.join(root, "uploads");
        await mkdir(uploads, { recursive: true });
        let photoFile = current?.photoFile ?? null;
        if (photo) {
          if (photoFile) {
            await rm(path.join(uploads, photoFile), { force: true });
          }
          photoFile = `${id}-photo.${photo.ext}`;
          await writeFile(path.join(uploads, photoFile), photo.bytes);
        }
        let resumeFile = current?.resumeFile ?? null;
        let resumeName = current?.resumeName ?? null;
        if (resume) {
          if (resumeFile) {
            await rm(path.join(uploads, resumeFile), { force: true });
          }
          resumeFile = `${id}-resume.pdf`;
          resumeName = path.basename(resume.filename).replace(/[^\w.\- ]/g, "") || "resume.pdf";
          await writeFile(path.join(uploads, resumeFile), resume.bytes);
        }
        const next: Profile = {
          id,
          userId: account.id,
          name: input.name.trim(),
          headline: input.headline.trim(),
          category: input.category as Profile["category"],
          field: input.field,
          qualification: input.qualification,
          county: input.county,
          years: Number(input.years),
          rateLabel: input.rateLabel,
          bio: input.bio.trim(),
          skills: input.details.skillRecords.map((skill) => skill.label),
          phone: input.phone.trim(),
          email: input.email.trim(),
          photoFile,
          resumeFile,
          resumeName,
          details: input.details,
        };
        if (current) {
          Object.assign(current, next);
        } else {
          db.profiles.push(next);
        }
        account.name = next.name;
        await persist(root, db);
        return { ok: true as const, id };
      });
    },

    async publishEmployer(
      userId: string,
      input: { organization: string; county: string; about: string; details: EmployerDetails; logo: { bytes: Buffer; mime: string } | null },
    ) {
      return withLock(root, async () => {
        const db = await load(root);
        const account = db.users.find((item) => item.id === userId);
        const organization = input.organization.trim();
        if (!account || organization.length < 2 || organization.length > 120 || input.about.trim().length > 1000 || !counties.includes(input.county)) {
          return { ok: false as const, code: "invalid" as const, message: "Add the organization name and a Kenyan county." };
        }
        const current = db.employerProfiles.find((item) => item.userId === account.id);
        let logoFile = input.details.logoFile;
        if (input.logo) {
          const inspected = inspectUpload(input.logo.bytes, input.logo.mime, "photo");
          if (!inspected.ok) {
            return { ok: false as const, code: "photo" as const, message: "Use a JPEG, PNG, or WebP logo." };
          }
          const uploads = path.join(root, "uploads");
          await mkdir(uploads, { recursive: true });
          if (logoFile) {
            await rm(path.join(uploads, logoFile), { force: true });
          }
          logoFile = `${account.id}-logo.${inspected.ext}`;
          await writeFile(path.join(uploads, logoFile), input.logo.bytes);
        }
        const details = { ...input.details, logoFile };
        const when = new Date().toISOString();
        const membership = account.memberships.find((item) => item.accountType === "employer");
        if (membership) {
          membership.status = "active";
        } else {
          account.memberships.push({ id: randomUUID(), accountType: "employer", status: "active", createdAt: when });
        }
        account.activeAccount = "employer";
        account.role = "employer";
        account.accountReview = false;
        account.employerDraft = null;
        if (current) {
          current.organization = organization;
          current.county = input.county;
          current.about = input.about.trim();
          current.details = details;
        } else {
          db.employerProfiles.push({ userId: account.id, organization, county: input.county, about: input.about.trim(), details });
        }
        await persist(root, db);
        return { ok: true as const };
      });
    },

    async logo(userId: string) {
      return withLock(root, async () => {
        const db = await load(root);
        const profile = db.employerProfiles.find((item) => item.userId === userId);
        const file = profile?.details.logoFile;
        if (!file || file.includes("..") || file.includes("/") || file.includes("\\")) {
          return null;
        }
        let bytes: Buffer;
        try {
          bytes = await readFile(path.join(root, "uploads", file));
        } catch {
          return null;
        }
        const type = file.endsWith(".png") ? "image/png" : file.endsWith(".webp") ? "image/webp" : "image/jpeg";
        return { bytes, type };
      });
    },

    async photo(id: string) {
      return withLock(root, async () => {
        const db = await load(root);
        const profile = db.profiles.find((item) => item.id === id);
        if (!profile?.photoFile || profile.photoFile.includes("..") || profile.photoFile.includes("/") || profile.photoFile.includes("\\")) {
          return null;
        }
        const bytes = await readFile(path.join(root, "uploads", profile.photoFile));
        const type = profile.photoFile.endsWith(".png")
          ? "image/png"
          : profile.photoFile.endsWith(".webp")
            ? "image/webp"
            : "image/jpeg";
        return { bytes, type };
      });
    },

    async resume(id: string) {
      return withLock(root, async () => {
        const db = await load(root);
        const profile = db.profiles.find((item) => item.id === id);
        if (!profile?.resumeFile || profile.resumeFile.includes("..") || profile.resumeFile.includes("/") || profile.resumeFile.includes("\\")) {
          return null;
        }
        const bytes = await readFile(path.join(root, "uploads", profile.resumeFile));
        return { bytes, filename: profile.resumeName || "resume.pdf", ownerId: profile.userId };
      });
    },
  };
}

export const marketplace = openMarketplace(path.join(process.cwd(), "data"));
