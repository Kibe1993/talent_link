import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { counties, fieldBelongs, isCategory, qualifications, rateLabels } from "./catalog";
import { hashPassword, verifyPassword } from "./passwords";
import { filterProfiles } from "./search";
import { buildSeed } from "./seed";
import { migrateUser, sessionFrom } from "./accounts";
import { availabilities, employmentTypes } from "./types";
import type {
  CandidateDetails,
  CandidatePublishInput,
  Database,
  EmployerDetails,
  EmployerPublishInput,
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
    const skipSeed = process.env.NODE_ENV === "production" && process.env.SEED_DEMO_DATA === "false";
    const initial: Database = skipSeed
      ? { users: [], profiles: [], employerProfiles: [], subscriptions: [], payments: [], testimonies: [], messages: [], jobs: [], savedCandidates: [], applications: [] }
      : await buildSeed(root);
    await persist(root, initial);
    return initial;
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
  if (!Array.isArray(db.jobs)) db.jobs = [];
  if (!Array.isArray(db.payments)) {
    db.payments = [];
  }
  if (!Array.isArray(db.employerProfiles)) {
    db.employerProfiles = [];
  }
  if (!Array.isArray(db.savedCandidates)) {
    db.savedCandidates = [];
  }
  if (!Array.isArray(db.applications)) db.applications = [];
  for (const profile of db.profiles) {
    if (!profile.availability) profile.availability = "full-time";
    if (typeof profile.visible !== "boolean") profile.visible = true;
  }
  for (const job of db.jobs) {
    if (!job.employmentType) job.employmentType = "full-time";
    if (!Array.isArray(job.skills)) job.skills = [];
    if (!Number.isInteger(job.experienceMinYears)) job.experienceMinYears = 0;
    if (job.applicationDeadline === undefined) job.applicationDeadline = null;
  }
  for (const user of db.users) {
    migrateUser(user);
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
    isAdmin: false,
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

function candidateEssentialsCheck(input: { name: string; headline: string; phone: string; county: string; field: string; bio: string; details: CandidateDetails }): string | null {
  if (input.name.trim().length < 2 || input.headline.trim().length < 2 || input.bio.trim().length < 20) {
    return "Add your name, a headline, and a short professional summary.";
  }
  if (input.phone.replace(/\D/g, "").length < 9 || !input.county || !input.field) {
    return "Add a phone number, county, and profession.";
  }
  if (input.details.skillRecords.length === 0) {
    return "Add at least one skill.";
  }
  return null;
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
  const catOk = isCategory(input.category);
  const fieldOk = fieldBelongs(input.category, input.field);
  if (!catOk || !fieldOk) {
    return "invalid";
  }
  const qualOk = qualifications.includes(input.qualification as (typeof qualifications)[number]);
  if (!qualOk) {
    return "invalid";
  }
  const countyOk = counties.includes(input.county);
  const rateOk = rateLabels.includes(input.rateLabel as (typeof rateLabels)[number]);
  if (!countyOk || !rateOk) {
    return "invalid";
  }
  const years = Number(input.years);
  if (!Number.isInteger(years) || years < 0 || years > 60) {
    return "invalid";
  }
  const availOk = availabilities.includes(input.availability as (typeof availabilities)[number]);
  const visibleOk = typeof input.visible === "boolean";
  if (!availOk || !visibleOk) {
    return "invalid";
  }
  const emailOkResult = emailOk(email);
  const phoneDigits = phone.replace(/\D/g, "").length;
  if (!emailOkResult || phoneDigits < 9) {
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
            role: null,
            clerkId: input.clerkId,
            createdAt: new Date().toISOString(),
            memberships: [],
            activeAccount: null,
            accountReview: false,
          };
          db.users.push(user);
          await persist(root, db);
        } else if (user.clerkId !== input.clerkId || user.email !== email) {
          user.clerkId = input.clerkId;
          user.email = email;
          await persist(root, db);
        }
        return toViewer(user, db);
      });
    },

    async deleteUser(userId: string): Promise<void> {
      return withLock(root, async () => {
        const db = await load(root);
        db.users = db.users.filter((u) => u.id !== userId);
        db.profiles = db.profiles.filter((p) => p.userId !== userId);
        db.employerProfiles = db.employerProfiles.filter((p) => p.userId !== userId);
        await persist(root, db);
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

    async setRole(userId: string, account: Role) {
      return withLock(root, async () => {
        const db = await load(root);
        const user = db.users.find((item) => item.id === userId);
        if (!user) {
          return { ok: false as const, code: "missing" as const };
        }
        user.role = account;
        user.activeAccount = account;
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

    async savedCandidateIdsFor(employerId: string) {
      return withLock(root, async () => {
        const db = await load(root);
        return db.savedCandidates.filter((item) => item.employerId === employerId).map((item) => item.candidateId);
      });
    },

    async savedProfilesFor(employerId: string) {
      return withLock(root, async () => {
        const db = await load(root);
        const saved = db.savedCandidates.filter((item) => item.employerId === employerId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        return saved.flatMap((item) => {
          const profile = db.profiles.find((candidate) => candidate.id === item.candidateId);
          return profile ? [profile] : [];
        });
      });
    },

    async setSavedCandidate(user: SessionUser, candidateId: string, saved: boolean) {
      return withLock(root, async () => {
        const db = await load(root);
        const employer = db.users.find((account) => account.id === user.id);
        const profile = db.profiles.find((candidate) => candidate.id === candidateId);
        const canSave = employer?.activeAccount === "employer" && employer.memberships.some((item) => item.accountType === "employer" && item.status === "active");
        if (!canSave || !profile || profile.userId === user.id) {
          return { ok: false as const, code: "forbidden" as const };
        }
        const existing = db.savedCandidates.find((item) => item.employerId === user.id && item.candidateId === candidateId);
        if (saved && !existing) {
          db.savedCandidates.push({ employerId: user.id, candidateId, createdAt: new Date().toISOString() });
          await persist(root, db);
        } else if (!saved && existing) {
          db.savedCandidates = db.savedCandidates.filter((item) => item !== existing);
          await persist(root, db);
        }
        return { ok: true as const };
      });
    },

    async shortlistedCountFor(candidateId: string) {
      return withLock(root, async () => {
        const db = await load(root);
        const employerIds = new Set(db.savedCandidates.filter((item) => item.candidateId === candidateId).map((item) => item.employerId));
        return employerIds.size;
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
        } else if (input.removePhoto && photoFile) {
          await rm(path.join(uploads, photoFile), { force: true });
          photoFile = null;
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
        } else if (input.removeResume && resumeFile) {
          await rm(path.join(uploads, resumeFile), { force: true });
          resumeFile = null;
          resumeName = null;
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
          availability: input.availability as Profile["availability"],
          visible: input.visible,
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

    async startPayment(
      user: SessionUser,
      input: { plan: PlanId; provider: PaymentProvider; phone: string },
      mode: "sandbox" | "live" | "disabled",
      origin: string,
    ) {
      return withLock(root, async () => {
        const db = await load(root);
        const account = db.users.find((item) => item.id === user.id);
        if (!account || account.activeAccount !== "employer" || !account.memberships.some((item) => item.accountType === "employer" && item.status === "active")) {
          return { ok: false as const, code: "forbidden" as const };
        }
        if (mode === "disabled") {
          return { ok: false as const, code: "provider" as const };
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
        if (!employmentTypes.includes(input.employmentType) || input.experienceMinYears < 0 || input.experienceMinYears > 60 || !Number.isInteger(input.experienceMinYears) || input.skills.length > 20 || input.skills.some((skill) => skill.length > 60)) {
          return { ok: false as const, code: "invalid" as const };
        }
        if (input.applicationDeadline && !/^\d{4}-\d{2}-\d{2}$/.test(input.applicationDeadline)) {
          return { ok: false as const, code: "invalid" as const };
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

    async applicationJobIdsFor(candidateId: string) {
      return withLock(root, async () => {
        const db = await load(root);
        return db.applications.filter((item) => item.candidateId === candidateId).map((item) => item.jobId);
      });
    },

    async applyForJob(user: SessionUser, jobId: string, message: string) {
      return withLock(root, async () => {
        const db = await load(root);
        const account = db.users.find((item) => item.id === user.id);
        const profile = db.profiles.find((item) => item.userId === user.id);
        const job = db.jobs.find((item) => item.id === jobId);
        const isCandidate = account?.activeAccount === "candidate" && account.memberships.some((item) => item.accountType === "candidate" && item.status === "active");
        if (!isCandidate || !profile || !profile.visible || !job) return { ok: false as const, code: "forbidden" as const };
        if (job.applicationDeadline && Date.parse(job.applicationDeadline + "T23:59:59Z") < Date.now()) return { ok: false as const, code: "closed" as const };
        if (message.trim().length < 20 || message.trim().length > 2000) return { ok: false as const, code: "invalid" as const };
        if (db.applications.some((item) => item.jobId === jobId && item.candidateId === user.id)) return { ok: false as const, code: "duplicate" as const };
        db.applications.push({
          id: randomUUID(), jobId, employerId: job.employerId, candidateId: user.id,
          candidateName: profile.name, candidateHeadline: profile.headline, message: message.trim(),
          status: "submitted", createdAt: new Date().toISOString(),
        });
        await persist(root, db);
        return { ok: true as const };
      });
    },

    async applicationsForCandidate(candidateId: string) {
      return withLock(root, async () => {
        const db = await load(root);
        return db.applications.filter((item) => item.candidateId === candidateId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((application) => ({
          application,
          job: db.jobs.find((item) => item.id === application.jobId) ?? null,
        }));
      });
    },

    async applicationsForEmployer(user: SessionUser) {
      return withLock(root, async () => {
        const db = await load(root);
        const account = db.users.find((item) => item.id === user.id);
        if (!account || account.activeAccount !== "employer" || !account.memberships.some((item) => item.accountType === "employer" && item.status === "active")) return null;
        return db.applications.filter((item) => item.employerId === user.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((application) => ({
          application,
          job: db.jobs.find((item) => item.id === application.jobId) ?? null,
        }));
      });
    },

    async reviewApplication(user: SessionUser, applicationId: string, status: "reviewed" | "declined") {
      return withLock(root, async () => {
        const db = await load(root);
        const account = db.users.find((item) => item.id === user.id);
        const application = db.applications.find((item) => item.id === applicationId);
        if (!account || account.activeAccount !== "employer" || !account.memberships.some((item) => item.accountType === "employer" && item.status === "active") || !application || application.employerId !== user.id) {
          return { ok: false as const, code: "forbidden" as const };
        }
        application.status = status;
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

    async saveEmployerProfile(user: SessionUser, input: { organization: string; county: string; about: string; details?: EmployerDetails | null; logo?: { bytes: Buffer; mime: string } | null }) {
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
        let logoFile = current?.details?.logoFile ?? null;
        if (input.logo) {
          const inspected = inspectUpload(input.logo.bytes, input.logo.mime, "photo");
          if (!inspected.ok) {
            return { ok: false as const, code: "photo" as const };
          }
          const uploads = path.join(root, "uploads");
          await mkdir(uploads, { recursive: true });
          if (logoFile) {
            await rm(path.join(uploads, logoFile), { force: true });
          }
          logoFile = `${user.id}-logo.${inspected.ext}`;
          await writeFile(path.join(uploads, logoFile), input.logo.bytes);
        }
        const details = input.details ?? current?.details ?? null;
        if (details && logoFile !== (current?.details?.logoFile ?? null)) {
          details.logoFile = logoFile;
        }
        if (current) {
          current.organization = organization;
          current.county = input.county;
          current.about = about;
          if (details !== undefined) {
            current.details = details;
          }
        } else {
          db.employerProfiles.push({ userId: user.id, organization, county: input.county, about, details: details ?? null });
        }
        await persist(root, db);
        return { ok: true as const };
      });
    },

    async candidateDraft(userId: string): Promise<CandidateDetails | null> {
      return withLock(root, async () => {
        const db = await load(root);
        const profile = db.profiles.find((item) => item.userId === userId);
        return profile?.details ?? null;
      });
    },

    async saveCandidateDraft(userId: string, details: CandidateDetails) {
      return withLock(root, async () => {
        const db = await load(root);
        const current = db.profiles.find((item) => item.userId === userId);
        if (current) {
          current.details = details;
          await persist(root, db);
        } else {
          const id = randomUUID();
          db.profiles.push({
            id,
            userId,
            name: "",
            headline: "",
            category: "artisans",
            field: "",
            qualification: "",
            county: "",
            years: 0,
            availability: "full-time",
            visible: false,
            rateLabel: "",
            bio: "",
            skills: [],
            phone: "",
            email: "",
            photoFile: null,
            resumeFile: null,
            resumeName: null,
            details,
            lastUpdatedAt: null,
          });
          await persist(root, db);
        }
        return { ok: true as const };
      });
    },

    async publishCandidate(userId: string, input: CandidatePublishInput) {
      return withLock(root, async () => {
        const db = await load(root);
        const account = db.users.find((item) => item.id === userId);
        if (!account) {
          return { ok: false as const, code: "forbidden" as const };
        }
        const invalid = validateProfile({
          name: input.name,
          headline: input.headline,
          category: input.category,
          field: input.field,
          qualification: input.qualification,
          county: input.county,
          years: input.years,
          availability: input.details.preferences.availability || "full-time",
          visible: input.details.visibility === "public",
          rateLabel: input.rateLabel,
          bio: input.bio,
          skills: input.skills,
          phone: input.phone,
          email: input.email,
          photo: input.photo,
          resume: input.resume,
        });
        if (invalid) {
          return { ok: false as const, code: invalid };
        }
        const essentialsError = candidateEssentialsCheck(input);
        if (essentialsError) {
          return { ok: false as const, code: "required" as const };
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

        const current = db.profiles.find((item) => item.userId === userId);
        const id = current?.id ?? randomUUID();
        const uploads = path.join(path.join(root, "uploads"));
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

        const now = new Date().toISOString();
        const next: Profile = {
          id,
          userId,
          name: input.name.trim(),
          headline: input.headline.trim(),
          category: input.category as Profile["category"],
          field: input.field,
          qualification: input.qualification,
          county: input.county,
          years: Number(input.years),
          availability: (input.details.preferences.availability || "full-time") as Profile["availability"],
          visible: input.details.visibility === "public",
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
          details: input.details,
          lastUpdatedAt: now,
        };

        if (current) {
          Object.assign(current, next);
        } else {
          db.profiles.push(next);
        }
        account.name = next.name;
        const existingMembership = account.memberships.find((item) => item.accountType === "candidate");
        if (!existingMembership) {
          account.memberships.push({ id: randomUUID(), accountType: "candidate", status: "active", createdAt: now });
        } else if (existingMembership.status !== "active") {
          existingMembership.status = "active";
        }
        account.activeAccount = "candidate";
        account.role = "candidate";
        await persist(root, db);
        return { ok: true as const, id };
      });
    },

    async publishEmployer(userId: string, input: EmployerPublishInput) {
      return withLock(root, async () => {
        const db = await load(root);
        const account = db.users.find((item) => item.id === userId);
        if (!account) {
          return { ok: false as const, code: "forbidden" as const };
        }
        const organization = input.organization.trim();
        const about = input.about.trim();
        if (organization.length < 2 || organization.length > 120 || about.length > 1000 || !counties.includes(input.county)) {
          return { ok: false as const, code: "invalid" as const };
        }
        let logo: { bytes: Buffer; ext: string } | null = null;
        if (input.logo) {
          const inspected = inspectUpload(input.logo.bytes, input.logo.mime, "photo");
          if (!inspected.ok) {
            return { ok: false as const, code: "photo" as const };
          }
          logo = { bytes: input.logo.bytes, ext: inspected.ext };
        }
        const current = db.employerProfiles.find((item) => item.userId === userId);
        const uploads = path.join(root, "uploads");
        await mkdir(uploads, { recursive: true });
        let logoFile = current?.details?.logoFile ?? null;
        if (logo) {
          if (logoFile) {
            await rm(path.join(uploads, logoFile), { force: true });
          }
          logoFile = `${userId}-logo.${logo.ext}`;
          await writeFile(path.join(uploads, logoFile), logo.bytes);
        }
        const details: EmployerDetails = { ...input.details, logoFile };
        if (current) {
          current.organization = organization;
          current.county = input.county;
          current.about = about;
          current.details = details;
        } else {
          db.employerProfiles.push({ userId, organization, county: input.county, about, details });
        }
        const now = new Date().toISOString();
        const existingMembership = account.memberships.find((item) => item.accountType === "employer");
        if (!existingMembership) {
          account.memberships.push({ id: randomUUID(), accountType: "employer", status: "active", createdAt: now });
        } else if (existingMembership.status !== "active") {
          existingMembership.status = "active";
        }
        account.activeAccount = "employer";
        account.role = "employer";
        await persist(root, db);
        return { ok: true as const };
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

    async logo(userId: string) {
      return withLock(root, async () => {
        const db = await load(root);
        const employer = db.employerProfiles.find((item) => item.userId === userId);
        const logoFile = employer?.details?.logoFile;
        if (!logoFile || logoFile.includes("..") || logoFile.includes("/") || logoFile.includes("\\")) {
          return null;
        }
        const bytes = await readFile(path.join(root, "uploads", logoFile));
        const type = logoFile.endsWith(".png")
          ? "image/png"
          : logoFile.endsWith(".webp")
            ? "image/webp"
            : "image/jpeg";
        return { bytes, type };
      });
    },
  };
}

const marketplaceRoot = path.join(process.cwd(), "data");

export const marketplace = openMarketplace(marketplaceRoot);
