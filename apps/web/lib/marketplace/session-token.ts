import { createHmac, timingSafeEqual } from "node:crypto";
import { clerkConfigured } from "@/lib/config";

export const SESSION_COOKIE = "hra_session";
const FOURTEEN_DAYS = 14 * 24 * 60 * 60 * 1000;

function secret(): string {
  const configured = process.env.SESSION_SECRET;
  if (!configured) {
    if (!clerkConfigured && process.env.NODE_ENV === "production") {
      throw new Error("SESSION_SECRET must be set in production when Clerk is not configured.");
    }
    return "hrassistant-dev-session";
  }
  return configured;
}

function sign(payload: string) {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

export function createSessionValue(userId: string, now = Date.now()) {
  const payload = `${userId}.${now + FOURTEEN_DAYS}`;
  return `${payload}.${sign(payload)}`;
}

export function readSessionValue(raw: string | undefined, now = Date.now()) {
  if (!raw) {
    return null;
  }
  const parts = raw.split(".");
  if (parts.length !== 3) {
    return null;
  }
  const [userId, exp, signature] = parts;
  if (!userId || !exp || !signature || !/^[a-zA-Z0-9-]+$/.test(userId) || !/^\d+$/.test(exp)) {
    return null;
  }
  const expected = sign(`${userId}.${exp}`);
  const actualBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (actualBuffer.length !== expectedBuffer.length || !timingSafeEqual(actualBuffer, expectedBuffer)) {
    return null;
  }
  if (Number(exp) < now) {
    return null;
  }
  return userId;
}
