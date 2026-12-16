
import { apiUrl, readProblem } from "@/lib/api";
import type {
  AdminActivityEntry,
  AdminCandidateDetail,
  AdminCandidateListItem,
  AdminCategory,
  AdminEmployerDetail,
  AdminEmployerListItem,
  AdminPackage,
  AdminPaymentsResponse,
  AdminStats,
  AdminUserDetail,
  AdminUserListItem,
  AdminUserListResponse,
  AuditLogEntry,
  PaginationEnvelope,
  VerificationQueueEntry,
} from "./types";

export class AdminApiError extends Error {
  status: number;
  code: string | undefined;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "AdminApiError";
    this.status = status;
    this.code = code;
  }
}

function getBaseUrl(): string {
  if (typeof window !== "undefined") return window.location.origin;
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  if (process.env.NEXT_PUBLIC_VERCEL_URL) return process.env.NEXT_PUBLIC_VERCEL_URL;
  return `http://localhost:${process.env.PORT ?? 3000}`;
}

function snakeToCamel(obj: unknown): unknown {
  if (Array.isArray(obj)) return obj.map(snakeToCamel);
  if (obj !== null && typeof obj === "object") {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
      const camelKey = key.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase());
      result[camelKey] = snakeToCamel(value);
    }
    return result;
  }
  return obj;
}

async function adminFetch<T>(token: string, path: string, init?: RequestInit): Promise<T> {
  const url = `${getBaseUrl()}${apiUrl(path)}`;
  const response = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...init?.headers,
    },
    cache: "no-store",
  });
  if (!response.ok) {
    const problem = await readProblem(response);
    throw new AdminApiError(
      problem?.detail ?? `Request failed with status ${response.status}`,
      response.status,
      problem?.code,
    );
  }
  if (response.status === 204) {
    return undefined as T;
  }
  const data = await response.json();
  return snakeToCamel(data) as T;
}

async function adminMutate<T>(token: string, path: string, method: string, body?: unknown): Promise<T> {
  return adminFetch<T>(token, path, {
    method,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

export async function fetchAdminStats(token: string): Promise<AdminStats> {
  return adminFetch<AdminStats>(token, "/v1/admin/stats");
}

export async function fetchAdminActivity(token: string): Promise<{ items: AdminActivityEntry[] }> {
  return adminFetch<{ items: AdminActivityEntry[] }>(token, "/v1/admin/activity");
}

export async function fetchAdminCandidates(
  token: string,
  params: { search?: string; verificationStatus?: string; accountStatus?: string; page?: number; pageSize?: number },
): Promise<PaginationEnvelope<AdminCandidateListItem>> {
  const query = new URLSearchParams();
  if (params.search) query.set("search", params.search);
  if (params.verificationStatus) query.set("verificationStatus", params.verificationStatus);
  if (params.accountStatus) query.set("accountStatus", params.accountStatus);
  if (params.page) query.set("page", String(params.page));
  if (params.pageSize) query.set("pageSize", String(params.pageSize));
  const qs = query.toString();
  const result = await adminFetch<PaginationEnvelope<AdminCandidateListItem>>(token, `/v1/admin/candidates${qs ? "?" + qs : ""}`);
  for (const item of result.items) {
    if (!("fullName" in item) && "name" in item) (item as Record<string, unknown>).fullName = (item as Record<string, unknown>).name;
    if (!("accountStatus" in item) && "status" in item) (item as Record<string, unknown>).accountStatus = (item as Record<string, unknown>).status;
  }
  return result;
}

export async function fetchAdminCandidateDetail(token: string, id: string): Promise<AdminCandidateDetail> {
  return adminFetch<AdminCandidateDetail>(token, `/v1/admin/candidates/${id}`);
}

export async function fetchAdminEmployers(
  token: string,
  params: { search?: string; accountStatus?: string; page?: number; pageSize?: number },
): Promise<PaginationEnvelope<AdminEmployerListItem>> {
  const query = new URLSearchParams();
  if (params.search) query.set("search", params.search);
  if (params.accountStatus) query.set("accountStatus", params.accountStatus);
  if (params.page) query.set("page", String(params.page));
  if (params.pageSize) query.set("pageSize", String(params.pageSize));
  const qs = query.toString();
  const result = await adminFetch<PaginationEnvelope<AdminEmployerListItem>>(token, `/v1/admin/employers${qs ? "?" + qs : ""}`);
  for (const item of result.items) {
    if (!("accountStatus" in item) && "status" in item) (item as Record<string, unknown>).accountStatus = (item as Record<string, unknown>).status;
  }
  return result;
}

export async function fetchAdminEmployerDetail(token: string, id: string): Promise<AdminEmployerDetail> {
  return adminFetch<AdminEmployerDetail>(token, `/v1/admin/employers/${id}`);
}

export async function fetchVerificationQueue(
  token: string,
  params: { page?: number; pageSize?: number; subjectType?: "candidate" | "employer" },
): Promise<PaginationEnvelope<VerificationQueueEntry>> {
  const query = new URLSearchParams();
  if (params.page) query.set("page", String(params.page));
  if (params.pageSize) query.set("pageSize", String(params.pageSize));
  if (params.subjectType) query.set("subjectType", params.subjectType);
  const qs = query.toString();
  return adminFetch<PaginationEnvelope<VerificationQueueEntry>>(token, `/v1/admin/verification-queue${qs ? "?" + qs : ""}`);
}

export async function fetchAdminPayments(
  token: string,
  params: { status?: string; page?: number; pageSize?: number },
): Promise<AdminPaymentsResponse> {
  const query = new URLSearchParams();
  if (params.status) query.set("status", params.status);
  if (params.page) query.set("page", String(params.page));
  if (params.pageSize) query.set("pageSize", String(params.pageSize));
  const qs = query.toString();
  return adminFetch<AdminPaymentsResponse>(token, `/v1/admin/payments${qs ? "?" + qs : ""}`);
}

export async function fetchAdminPackages(token: string): Promise<{ items: AdminPackage[] }> {
  return adminFetch<{ items: AdminPackage[] }>(token, "/v1/admin/packages");
}

export async function fetchAdminCategories(token: string): Promise<{ items: AdminCategory[] }> {
  return adminFetch<{ items: AdminCategory[] }>(token, "/v1/admin/categories");
}

export async function fetchAuditLog(
  token: string,
  params: { action?: string; page?: number; pageSize?: number },
): Promise<PaginationEnvelope<AuditLogEntry>> {
  const query = new URLSearchParams();
  if (params.action) query.set("action", params.action);
  if (params.page) query.set("page", String(params.page));
  if (params.pageSize) query.set("pageSize", String(params.pageSize));
  const qs = query.toString();
  return adminFetch<PaginationEnvelope<AuditLogEntry>>(token, `/v1/admin/audit-log${qs ? "?" + qs : ""}`);
}

export async function verifyCandidate(token: string, id: string): Promise<void> {
  await adminMutate(token, `/v1/admin/candidates/${id}/verify`, "PATCH");
}

export async function suspendCandidate(token: string, id: string): Promise<void> {
  await adminMutate(token, `/v1/admin/candidates/${id}/suspend`, "PATCH");
}

export async function activateCandidate(token: string, id: string): Promise<void> {
  await adminMutate(token, `/v1/admin/candidates/${id}/activate`, "PATCH");
}

export async function deleteCandidate(token: string, id: string): Promise<void> {
  await adminMutate(token, `/v1/admin/candidates/${id}`, "DELETE");
}

export async function suspendEmployer(token: string, id: string): Promise<void> {
  await adminMutate(token, `/v1/admin/employers/${id}/suspend`, "PATCH");
}

export async function activateEmployer(token: string, id: string): Promise<void> {
  await adminMutate(token, `/v1/admin/employers/${id}/activate`, "PATCH");
}

export async function deleteEmployer(token: string, id: string): Promise<void> {
  await adminMutate(token, `/v1/admin/employers/${id}`, "DELETE");
}

export async function decideVerification(token: string, id: string, decision: string, reason?: string): Promise<void> {
  await adminMutate(token, `/v1/admin/verification/${id}`, "PATCH", { decision, reason: reason ?? "" });
}

export async function refundPayment(token: string, id: string, reason: string): Promise<void> {
  await adminMutate(token, `/v1/admin/payments/${id}/refund`, "POST", { reason });
}

export async function createPackage(token: string, pkg: Omit<AdminPackage, "id" | "createdAt" | "updatedAt">): Promise<AdminPackage> {
  return adminMutate<AdminPackage>(token, "/v1/admin/packages", "POST", pkg);
}

export async function updatePackage(token: string, id: string, pkg: Partial<AdminPackage>): Promise<AdminPackage> {
  return adminMutate<AdminPackage>(token, `/v1/admin/packages/${id}`, "PATCH", pkg);
}

export async function deletePackage(token: string, id: string): Promise<void> {
  await adminMutate(token, `/v1/admin/packages/${id}`, "DELETE");
}

export async function createCategory(token: string, cat: { name: string; type: string }): Promise<AdminCategory> {
  return adminMutate<AdminCategory>(token, "/v1/admin/categories", "POST", cat);
}

export async function updateCategory(token: string, id: string, cat: { name?: string; type?: string; active?: boolean }): Promise<AdminCategory> {
  return adminMutate<AdminCategory>(token, `/v1/admin/categories/${id}`, "PATCH", cat);
}

export async function deleteCategory(token: string, id: string): Promise<void> {
  await adminMutate(token, `/v1/admin/categories/${id}`, "DELETE");
}
export async function fetchAdminUsers(
  token: string,
  params: { search?: string; role?: string; status?: string; page?: number; pageSize?: number },
): Promise<AdminUserListResponse> {
  const query = new URLSearchParams();
  if (params.search) query.set("search", params.search);
  if (params.role) query.set("role", params.role);
  if (params.status) query.set("status", params.status);
  if (params.page) query.set("page", String(params.page));
  if (params.pageSize) query.set("pageSize", String(params.pageSize));
  const qs = query.toString();
  return adminFetch<AdminUserListResponse>(token, `/v1/admin/users${qs ? "?" + qs : ""}`);
}

export async function fetchAdminUserDetail(token: string, id: string): Promise<AdminUserDetail> {
  return adminFetch<AdminUserDetail>(token, `/v1/admin/users/${id}`);
}

export async function grantAdmin(token: string, id: string): Promise<void> {
  await adminMutate(token, `/v1/admin/users/${id}/grant-admin`, "PATCH");
}

export async function revokeAdmin(token: string, id: string): Promise<void> {
  await adminMutate(token, `/v1/admin/users/${id}/revoke-admin`, "PATCH");
}

export async function suspendUser(token: string, id: string): Promise<void> {
  await adminMutate(token, `/v1/admin/users/${id}/suspend`, "PATCH");
}

export async function activateUser(token: string, id: string): Promise<void> {
  await adminMutate(token, `/v1/admin/users/${id}/activate`, "PATCH");
}

export async function provisionAdmin(token: string, input: { clerkUserId: string; email?: string }): Promise<unknown> {
  return adminMutate<unknown>(token, "/v1/admin/admins", "POST", input);
}