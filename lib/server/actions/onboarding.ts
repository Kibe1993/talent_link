"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { currentUser } from "@clerk/nextjs/server";
import { requireAuth, type Principal } from "../auth/require-auth";
import { resolveAdminStatus } from "../auth/admin-status";
import { userRolesRepository } from "../repositories/user-roles.repository";
import { syncRoleMetadataBestEffort } from "../clerk";
import { rateLimit } from "../rate-limit";
import { DomainError, ErrUnauthenticated, ErrForbidden, ErrDatabaseUnavailable } from "../errors";
import { log } from "../logger";
import { isAccount } from "@/lib/marketplace/accounts";

export type SelectRoleResult = { ok: true } | { ok: false; error: string };

async function enforceSelectRoleRateLimit(principal: Principal): Promise<SelectRoleResult | null> {
  const headerList = await headers();
  const forwarded = headerList.get("x-forwarded-for");
  const ip = forwarded ? forwarded.split(",")[0].trim() : (headerList.get("x-real-ip") ?? "unknown");
  const key = `selectRole:${principal.userId}:${ip}`;
  try {
    const result = await rateLimit(key, 10, 60_000);
    if (!result.allowed) {
      return { ok: false, error: "Too many role-selection attempts. Please try again later." };
    }
    return null;
  } catch (err) {
    log.error("selectRole.rate_limit.store_unavailable", {
      userId: principal.userId,
      err: err instanceof Error ? err.message : String(err),
    });
    return { ok: false, error: "Unable to process your request right now. Please try again later." };
  }
}

export async function selectRole(formData: FormData): Promise<SelectRoleResult> {
  const rawAccount = formData.get("account");
  const accountValue = typeof rawAccount === "string" ? rawAccount : "";
  if (!isAccount(accountValue)) {
    return { ok: false, error: "Please choose either Candidate or Employer." };
  }

  let principal: Principal;
  try {
    principal = await requireAuth();
  } catch (err) {
    if (err instanceof DomainError && err.code === ErrUnauthenticated.code) {
      redirect("/sign-in");
    }
    if (err instanceof DomainError && err.code === ErrDatabaseUnavailable.code) {
      return { ok: false, error: "We could not reach your account. Please try again later." };
    }
    throw err;
  }

  const limited = await enforceSelectRoleRateLimit(principal);
  if (limited) return limited;

  const clerkUser = await currentUser();
  const adminStatus = resolveAdminStatus(clerkUser, principal);
  if (adminStatus.kind === "admin") {
    log.warn("selectRole.admin_rejected", { userId: principal.userId });
    redirect("/admin");
  }

  let existingRoles: string[];
  try {
    existingRoles = await userRolesRepository.findByUserId(principal.userId);
  } catch (err) {
    if (err instanceof DomainError && err.code === ErrDatabaseUnavailable.code) {
      return { ok: false, error: "We could not reach your account. Please try again later." };
    }
    log.error("selectRole.lookup_failed", {
      userId: principal.userId,
      err: err instanceof Error ? err.message : String(err),
    });
    return { ok: false, error: "We could not reach your account. Please try again later." };
  }

  if (existingRoles.length > 0) {
    redirect("/profile");
  }

  try {
    await userRolesRepository.insert(null, principal.userId, accountValue);
  } catch (err) {
    if (err instanceof DomainError && err.code === ErrDatabaseUnavailable.code) {
      return { ok: false, error: "We could not reach your account. Please try again later." };
    }
    log.error("selectRole.insert_failed", {
      userId: principal.userId,
      role: accountValue,
      err: err instanceof Error ? err.message : String(err),
    });
    return { ok: false, error: "We could not save your selection. Please try again later." };
  }

  await syncRoleMetadataBestEffort(principal.clerkUserId, accountValue);

  log.info("selectRole.completed", { userId: principal.userId, role: accountValue });

  redirect(`/get-started/${accountValue}`);
}