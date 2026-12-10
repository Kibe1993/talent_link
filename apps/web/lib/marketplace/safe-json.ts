export type SafeParseResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

export function safeParseJson<T = unknown>(raw: string): SafeParseResult<T> {
  try {
    const value = JSON.parse(raw) as T;
    return { ok: true, value };
  } catch {
    return { ok: false, error: "The submitted data was malformed. Please refresh and try again." };
  }
}