export interface LogContext {
  [key: string]: unknown;
}

const SECRET_KEYS = new Set([
  "CLERK_SECRET_KEY",
  "DATABASE_URL",
  "SUPABASE_DATABASE_URL",
  "CLERK_WEBHOOK_SECRET",
  "UPSTASH_REDIS_REST_TOKEN",
  "PAYPAL_CLIENT_SECRET",
  "MPESA_CONSUMER_SECRET",
  "MPESA_PASSKEY",
  "MPESA_WEBHOOK_SECRET",
  "SESSION_SECRET",
  "DB_SSL_ROOT_CERT",
]);

const ALLOWED_CONTEXT_KEYS = new Set([
  "requestId",
  "clerkUserId",
  "userId",
  "candidateId",
  "employerId",
  "entitlementId",
  "paymentId",
  "packageId",
  "verificationId",
  "messageId",
  "svixId",
  "eventType",
  "checkoutRequestId",
  "approved",
  "err",
  "status",
  "reason",
  "action",
  "entityType",
  "entityId",
  "adminId",
  "code",
  "stage",
  "route",
  "attempts",
  "errorName",
  "count",
  "limit",
  "windowMs",
  "retryAfter",
  "period",
  "resultCount",
  "viewerRole",
  "failureCategory",
  "operatorHint",
  "runtime",
  "hostPresent",
  "kind",
  "publicId",
  "folder",
  "sizeBytes",
  "bucket",
  "key",
  "mimeType",
  "cvChoice",
  "resumeDocumentId",
  "photoUrl",
  "surface",
  "convertedAt",
  "amountCents",
  "candidateProfileId",
  "applicationId",
  "jobId",
  "providerRef",
  "provider",
  "detail",
  "causeCode",
  "diagnostic",
  "diagnosticMessage",
]);

function redact(context: LogContext): LogContext {
  const safe: LogContext = {};
  for (const [key, value] of Object.entries(context)) {
    if (SECRET_KEYS.has(key)) continue;
    if (!ALLOWED_CONTEXT_KEYS.has(key) && typeof value === "string" && value.length > 100) continue;
    safe[key] = value;
  }
  return safe;
}

function format(event: string, context: LogContext): string {
  return JSON.stringify({
    event,
    timestamp: new Date().toISOString(),
    requestId: context.requestId ?? null,
    ...redact(context),
  });
}

export const log = {
  info(event: string, context: LogContext = {}): void {
    console.info(format(event, context));
  },
  warn(event: string, context: LogContext = {}): void {
    console.warn(format(event, context));
  },
  error(event: string, context: LogContext = {}): void {
    console.error(format(event, context));
  },
  debug(event: string, context: LogContext = {}): void {
    if (process.env.NODE_ENV !== "production") {
      console.debug(format(event, context));
    }
  },
};