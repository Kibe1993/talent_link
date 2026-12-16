import { log } from "@/lib/server/logger";

export type NotificationCategory = "job_alerts" | "messages" | "marketing";

export type NotificationPreferences = {
  job_alerts: boolean;
  messages: boolean;
  marketing: boolean;
};

export const DEFAULT_PREFERENCES: NotificationPreferences = {
  job_alerts: true,
  messages: true,
  marketing: false,
};

const VALID_CATEGORIES: ReadonlySet<string> = new Set(["job_alerts", "messages", "marketing"]);

export function readNotificationPreferences(details: Record<string, unknown> | null): NotificationPreferences {
  if (!details) return DEFAULT_PREFERENCES;

  const raw = details.notificationPreferences;
  if (raw === null || raw === undefined) return DEFAULT_PREFERENCES;

  if (typeof raw !== "object" || Array.isArray(raw)) {
    log.warn("candidate.settings.preferences.parse_failed", { reason: "not_an_object" });
    return DEFAULT_PREFERENCES;
  }

  const obj = raw as Record<string, unknown>;
  const result: NotificationPreferences = { ...DEFAULT_PREFERENCES };

  for (const key of Object.keys(DEFAULT_PREFERENCES)) {
    if (!VALID_CATEGORIES.has(key)) continue;
    const val = obj[key];
    if (typeof val === "boolean") {
      result[key as NotificationCategory] = val;
    }
  }

  return result;
}

export function isValidNotificationCategory(value: string): value is NotificationCategory {
  return VALID_CATEGORIES.has(value);
}

export type CandidateExportPayload = {
  profile: {
    name: string;
    headline: string;
    bio: string;
    phone: string;
    email: string;
    field: string;
    qualification: string;
    years: number;
    availability: string;
    rate_label: string;
    skills: string[];
    profile_status: string;
    visibility: string;
    verification_status: string;
    profile_completion: number;
    last_updated_at: string;
    created_at: string;
  } | null;
  documents: Array<{
    kind: string;
    original_filename: string | null;
    mime_type: string;
    size_bytes: number;
    created_at: string;
  }>;
  videos: Array<{
    kind: string;
    language: string;
    duration_seconds: number | null;
    size_bytes: number;
    created_at: string;
  }>;
  applications: Array<{
    job_title: string | null;
    employer_organization: string | null;
    status: string;
    created_at: string;
  }>;
  generated_at: string;
};