import { auth, currentUser } from "@clerk/nextjs/server";
import { getPool, classifyDbError, operatorHintFor, type QueryResult } from "../db";
import { DomainError, ErrUnauthenticated, ErrAccountInactive, ErrAccountDeleted, ErrDatabaseUnavailable } from "../errors";
import { log } from "../logger";
import { usersRepository } from "../repositories/users.repository";

export type Role = "candidate" | "employer" | "staff" | "admin";

export interface Principal {
  userId: string;
  clerkUserId: string;
  email: string | null;
  roles: Role[];
}

interface SyncedUserRow {
  id: string;
  status: string;
}

interface RoleRow {
  role: string;
}

async function syncUser(clerkUserId: string, email: string | null): Promise<SyncedUserRow> {
  try {
    const existing = await usersRepository.findByClerkId(clerkUserId);
    if (existing?.status === "deleted") {
      log.warn("auth.deleted_user.blocked", { clerkUserId });
      throw ErrAccountDeleted;
    }
    const user = await usersRepository.upsertFromWebhook(null, clerkUserId, email);
    return { id: user.id, status: user.status };
  } catch (err) {
    if (err instanceof DomainError) throw err;
    const failureCategory = classifyDbError(err);
    log.error("auth.sync.db_error", {
      clerkUserId,
      failureCategory,
      operatorHint: operatorHintFor(failureCategory),
      err: err instanceof Error ? err.message : String(err),
    });
    throw ErrDatabaseUnavailable;
  }
}

async function loadRoles(userId: string): Promise<Role[]> {
  let rows: QueryResult<RoleRow>;
  try {
    rows = await (await getPool()).query<RoleRow>(
      `SELECT role FROM user_roles WHERE user_id = $1`,
      [userId],
    );
  } catch (err) {
    const failureCategory = classifyDbError(err);
    log.error("auth.roles.db_error", {
      userId,
      failureCategory,
      operatorHint: operatorHintFor(failureCategory),
      err: err instanceof Error ? err.message : String(err),
    });
    if (err instanceof DomainError && err.code === "database_unavailable") throw err;
    throw ErrDatabaseUnavailable;
  }
  return rows.map((r) => r.role as Role);
}

export async function buildPrincipal(): Promise<Principal> {
  const session = await auth();
  if (!session.userId) {
    throw ErrUnauthenticated;
  }

  const clerkUser = await currentUser();
  const email = clerkUser?.emailAddresses?.[0]?.emailAddress ?? null;

  const synced = await syncUser(session.userId, email);
  if (synced.status !== "active") {
    throw ErrAccountInactive;
  }

  const roles = await loadRoles(synced.id);

  return {
    userId: synced.id,
    clerkUserId: session.userId,
    email,
    roles,
  };
}

export async function getSessionUserId(): Promise<string | null> {
  const session = await auth();
  return session.userId;
}