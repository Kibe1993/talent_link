import axios from "axios";

import { apiBaseUrl } from "./config";

export function apiUrl(path: string): string {
  const base = apiBaseUrl();
  return `${base.replace(/\/$/, "")}${path}`;
}

export const apiClient = axios.create({
  baseURL: apiBaseUrl(),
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
