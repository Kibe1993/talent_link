import { vi, describe, it, expect, beforeEach } from "vitest";

const mocks = vi.hoisted(() => ({
  getViewer: vi.fn(),
  getSupabaseUserId: vi.fn(),
  candidateFindByUserId: vi.fn(),
  employerFindByUserId: vi.fn(),
  redirect: vi.fn(),
  CandidateProfileManagement: vi.fn(),
  EmployerProfileManagement: vi.fn(),
}));

vi.mock("@/lib/marketplace/queries", () => ({
  getViewer: mocks.getViewer,
  getSupabaseUserId: mocks.getSupabaseUserId,
}));

vi.mock("@/lib/server/repositories/candidate-profiles.repository", () => ({
  candidateProfilesRepository: { findByUserId: mocks.candidateFindByUserId },
}));

vi.mock("@/lib/server/repositories/employer-profiles.repository", () => ({
  employerProfilesRepository: { findByUserId: mocks.employerFindByUserId },
}));

vi.mock("next/navigation", () => ({
  redirect: mocks.redirect,
}));

vi.mock("@/components/profile/CandidateProfileManagement", () => ({
  CandidateProfileManagement: mocks.CandidateProfileManagement,
}));

vi.mock("@/components/profile/EmployerProfileManagement", () => ({
  EmployerProfileManagement: mocks.EmployerProfileManagement,
}));

vi.mock("@/components/profile/ProfileModalWrapper", () => ({
  ProfileModalWrapper: vi.fn(({ children }) => children),
}));

vi.mock("@/components/profile/panels/CandidateEditPanel", () => ({ CandidateEditPanel: vi.fn(() => null) }));
vi.mock("@/components/profile/panels/CandidateJobsPanel", () => ({ CandidateJobsPanel: vi.fn(() => null) }));
vi.mock("@/components/profile/panels/CandidateMessagesPanel", () => ({ CandidateMessagesPanel: vi.fn(() => null) }));
vi.mock("@/components/profile/panels/CandidateDocumentsPanel", () => ({ CandidateDocumentsPanel: vi.fn(() => null) }));
vi.mock("@/components/profile/panels/CandidateVerificationPanel", () => ({ CandidateVerificationPanel: vi.fn(() => null) }));
vi.mock("@/components/profile/panels/CandidateNotificationsPanel", () => ({ CandidateNotificationsPanel: vi.fn(() => null) }));
vi.mock("@/components/profile/panels/CandidateSettingsPanel", () => ({ CandidateSettingsPanel: vi.fn(() => null) }));
vi.mock("@/components/profile/panels/EmployerSearchPanel", () => ({ EmployerSearchPanel: vi.fn(() => null) }));
vi.mock("@/components/profile/panels/EmployerJobsPanel", () => ({ EmployerJobsPanel: vi.fn(() => null) }));
vi.mock("@/components/profile/panels/EmployerSavedPanel", () => ({ EmployerSavedPanel: vi.fn(() => null) }));
vi.mock("@/components/profile/panels/EmployerMessagesPanel", () => ({ EmployerMessagesPanel: vi.fn(() => null) }));
vi.mock("@/components/profile/panels/EmployerPaymentsPanel", () => ({ EmployerPaymentsPanel: vi.fn(() => null) }));
vi.mock("@/components/profile/panels/EmployerNotificationsPanel", () => ({ EmployerNotificationsPanel: vi.fn(() => null) }));
vi.mock("@/components/profile/panels/EmployerSettingsPanel", () => ({ EmployerSettingsPanel: vi.fn(() => null) }));

vi.mock("@/lib/marketplace/params", () => ({ one: (v: unknown) => (Array.isArray(v) ? v[0] : v) }));

vi.mock("@/components/shell.module.css", () => ({ default: {} }));
vi.mock("@/app/profile/profile.module.css", () => ({ default: {} }));

import ProfilePage from "@/app/profile/page";

const searchParams = Promise.resolve({});

function setupRedirectThrow() {
  mocks.redirect.mockImplementation((url: string) => {
    const err = new Error(`redirect:${url}`);
    (err as unknown as { digest: string }).digest = `REDIRECT:${url}`;
    throw err;
  });
}

function makeViewer(overrides: Record<string, unknown> = {}) {
  return {
    id: "u1",
    email: "u@x.com",
    name: "Test User",
    role: null as string | null,
    memberships: [] as string[],
    accountReview: false,
    subscribed: false,
    plan: null,
    subscriptionExpiresAt: null,
    isAdmin: false,
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  setupRedirectThrow();
  mocks.CandidateProfileManagement.mockReturnValue({ type: "CandidateProfileManagement" });
  mocks.EmployerProfileManagement.mockReturnValue({ type: "EmployerProfileManagement" });
  mocks.getSupabaseUserId.mockResolvedValue("supa_1");
  mocks.candidateFindByUserId.mockResolvedValue({ headline: "Software Engineer" });
  mocks.employerFindByUserId.mockResolvedValue({ organization: "Acme Ltd" });
});

describe("/profile route", () => {
  it("unauthenticated → redirect to /sign-in", async () => {
    mocks.getViewer.mockResolvedValue({ kind: "unauthenticated" });
    await expect(ProfilePage({ searchParams })).rejects.toThrow();
    expect(mocks.redirect).toHaveBeenCalledWith("/sign-in");
  });

  it("admin → redirect to /admin", async () => {
    mocks.getViewer.mockResolvedValue({ kind: "viewer", viewer: makeViewer({ isAdmin: true, role: "admin" }) });
    await expect(ProfilePage({ searchParams })).rejects.toThrow();
    expect(mocks.redirect).toHaveBeenCalledWith("/admin");
  });

  it("unonboarded (role === null) → redirect to /get-started", async () => {
    mocks.getViewer.mockResolvedValue({ kind: "viewer", viewer: makeViewer({ role: null, memberships: [] }) });
    await expect(ProfilePage({ searchParams })).rejects.toThrow();
    expect(mocks.redirect).toHaveBeenCalledWith("/get-started");
  });

  it("candidate → renders CandidateProfileManagement", async () => {
    const viewer = makeViewer({ role: "candidate", memberships: ["candidate"] });
    mocks.getViewer.mockResolvedValue({ kind: "viewer", viewer });
    const result = await ProfilePage({ searchParams });
    const mgmt = result.props.children[0];
    expect(mgmt).toMatchObject({ type: mocks.CandidateProfileManagement, props: { viewer, searchParams } });
  });

  it("employer → renders EmployerProfileManagement", async () => {
    const viewer = makeViewer({ role: "employer", memberships: ["employer"] });
    mocks.getViewer.mockResolvedValue({ kind: "viewer", viewer });
    const result = await ProfilePage({ searchParams });
    const mgmt = result.props.children[0];
    expect(mgmt).toMatchObject({ type: mocks.EmployerProfileManagement, props: { viewer, searchParams } });
  });

  it("infrastructure_error → renders error state without crashing", async () => {
    mocks.getViewer.mockResolvedValue({ kind: "infrastructure_error", error: new Error("db down"), stage: "auth" });
    const result = await ProfilePage({ searchParams });
    expect(mocks.redirect).not.toHaveBeenCalled();
    expect(result).toBeDefined();
  });

  it("candidate and employer rendering are mutually exclusive", async () => {
    const candidateViewer = makeViewer({ role: "candidate", memberships: ["candidate"] });
    mocks.getViewer.mockResolvedValue({ kind: "viewer", viewer: candidateViewer });
    const candidateResult = await ProfilePage({ searchParams });
    const candidateMgmt = candidateResult.props.children[0];
    expect(candidateMgmt).toMatchObject({ type: mocks.CandidateProfileManagement });
    expect(candidateMgmt.type).not.toBe(mocks.EmployerProfileManagement);

    const employerViewer = makeViewer({ role: "employer", memberships: ["employer"] });
    mocks.getViewer.mockResolvedValue({ kind: "viewer", viewer: employerViewer });
    const employerResult = await ProfilePage({ searchParams });
    const employerMgmt = employerResult.props.children[0];
    expect(employerMgmt).toMatchObject({ type: mocks.EmployerProfileManagement });
    expect(employerMgmt.type).not.toBe(mocks.CandidateProfileManagement);
  });
});