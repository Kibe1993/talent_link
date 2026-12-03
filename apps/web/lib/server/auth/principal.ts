import { auth, currentUser } from "@clerk/nextjs/server";
import { getPool, classifyDbError, operatorHintFor, type QueryResult } from "../db";
import { DomainError, ErrUnauthenticated, ErrAccountInactive, ErrDatabaseUnavailable } from "../errors";
import { log } from "../logger";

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
  let rows: QueryResult<SyncedUserRow>;
  try {
    rows = await (await getPool()).query<SyncedUserRow>(
      `INSERT INTO users (clerk_user_id, email)
       VALUES ($1, $2)
       ON CONFLICT (clerk_user_id) DO UPDATE
       SET email = EXCLUDED.email, updated_at = now()
       RETURNING id, status`,
      [clerkUserId, email],
    );
  } catch (err) {
    const failureCategory = classifyDbError(err);
    log.error("auth.sync.db_error", {
      clerkUserId,
      failureCategory,
      operatorHint: operatorHintFor(failureCategory),
      err: err instanceof Error ? err.message : String(err),
    });
    if (err instanceof DomainError && err.code === "database_unavailable") throw err;
    throw ErrDatabaseUnavailable;
  }
  if (rows.length === 0) {
    throw ErrDatabaseUnavailable;
  }
  return rows[0];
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