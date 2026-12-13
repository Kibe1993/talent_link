import { NextRequest } from "next/server";

export function buildNextRequest(
  method: "GET" | "POST" | "PATCH" | "DELETE" | "PUT",
  path: string,
  options: { body?: unknown; headers?: Record<string, string> } = {},
): NextRequest {
  const init: RequestInit = { method };
  if (options.body !== undefined) {
    init.body = JSON.stringify(options.body);
    init.headers = {
      "Content-Type": "application/json",
      ...options.headers,
    };
  } else if (options.headers) {
    init.headers = options.headers;
  }
  const url = `http://localhost:3000${path}`;
  return new NextRequest(url, init as never);
}

export async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  return JSON.parse(text);
}

export async function readProblem(response: Response): Promise<{
  type: string;
  title: string;
  status: number;
  detail: string;
  code: string;
} | null> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}