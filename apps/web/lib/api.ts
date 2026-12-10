import axios from "axios";
import { ErrConfiguration } from "@/lib/server/errors";

export function apiUrl(path: string): string {
  return "/api" + path;
}

export function serverBaseUrl(): string {
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  if (process.env.NEXT_PUBLIC_VERCEL_URL) return process.env.NEXT_PUBLIC_VERCEL_URL;
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  if (process.env.NODE_ENV === "production") throw ErrConfiguration;
  return `http://localhost:${process.env.PORT || 3000}`;
}

export function serverApiUrl(path: string): string {
  return `${serverBaseUrl()}/api${path}`;
}

export const apiClient = axios.create({
  baseURL: "/api",
  timeout: 10_000,
  headers: { Accept: "application/json" },
});

export type Problem = {
  type: string;
  title: string;
  status: number;
  detail: string;
  code: string;
};

export async function readProblem(response: Response): Promise<Problem | null> {
  try {
    const body: unknown = await response.json();
    if (!isProblem(body)) {
      return null;
    }
    return body;
  } catch {
    return null;
  }
}

function isProblem(value: unknown): value is Problem {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return typeof record.code === "string" && typeof record.detail === "string";
}
