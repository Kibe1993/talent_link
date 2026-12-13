import { cookies } from "next/headers";
import { createSessionValue, readSessionValue, SESSION_COOKIE } from "./session-token";

export async function setSession(userId: string) {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, createSessionValue(userId), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 14 * 24 * 60 * 60,
    secure: process.env.NODE_ENV === "production",
  });
}

export async function clearSession() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

export async function readSessionUserId() {
  const jar = await cookies();
  return readSessionValue(jar.get(SESSION_COOKIE)?.value);
}
