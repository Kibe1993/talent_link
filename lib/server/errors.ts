import { NextResponse } from "next/server";

export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail: string;
  code: string;
}

export function problem(status: number, code: string, title: string, detail: string): NextResponse {
  return NextResponse.json<ProblemDetails>(
    { type: "about:blank", title, status, detail, code },
    { status, headers: { "Content-Type": "application/problem+json" } },
  );
}

export function json<T>(status: number, body: T): NextResponse {
  return NextResponse.json(body, { status });
}

export class DomainError extends Error {
  constructor(
    public readonly code: string,
    public readonly httpStatus: number,
    public readonly title: string,
    message: string,
  ) {
    super(message);
    this.name = this.constructor.name;
  }
}

export const ErrNotFound = new DomainError("not_found", 404, "Not found", "The requested resource was not found.");
export const ErrForbidden = new DomainError("forbidden", 403, "Forbidden", "You do not have permission to perform this action.");
export const ErrUnauthenticated = new DomainError("unauthorized", 401, "Unauthorized", "A valid session token is required.");
export const ErrValidation = new DomainError("invalid_request", 400, "Bad request", "The request was invalid.");
export const ErrCannotSuspendSelf = new DomainError("cannot_suspend_self", 403, "Cannot suspend self", "An administrator cannot suspend their own account.");
export const ErrCannotModifySelf = new DomainError("cannot_modify_self", 403, "Cannot modify self", "An administrator cannot modify their own account this way.");
export const ErrAlreadyAdmin = new DomainError("already_admin", 409, "Already admin", "This user already has the admin role.");
export const ErrProvisioningNotAllowed = new DomainError("provisioning_not_allowed", 403, "Provisioning not allowed", "This administrator is not authorized to provision new admin accounts.");
export const ErrEntitlementExhausted = new DomainError("unlock_limit_reached", 402, "Unlock limit reached", "The entitlement has no remaining unlocks.");
export const ErrContactNotUnlocked = new DomainError("candidate_not_unlocked", 403, "Candidate not unlocked", "You must unlock this candidate's contact information before sending a message.");
export const ErrPackageHasActiveEntitlements = new DomainError("has_active_entitlements", 409, "Has active entitlements", "This package has active entitlements and cannot be modified or deleted.");
export const ErrAlreadyProcessed = new DomainError("already_processed", 409, "Already processed", "This verification has already been processed.");
export const ErrInvalidPaymentState = new DomainError("invalid_payment_state", 409, "Invalid payment state", "This payment cannot be refunded in its current state.");
export const ErrDuplicateEvent = new DomainError("duplicate_event", 204, "Duplicate event", "This webhook event has already been processed.");
export const ErrInvalidEvent = new DomainError("invalid_event", 400, "Invalid event", "The webhook event type is not supported.");
export const ErrNoActiveEntitlement = new DomainError("no_active_entitlement", 403, "No active entitlement", "You do not have an active subscription entitlement.");
export const ErrEntitlementExpired = new DomainError("entitlement_expired", 403, "Entitlement expired", "Your subscription entitlement has expired.");
export const ErrAuthProviderUnavailable = new DomainError("auth_not_configured", 503, "Authentication not configured", "Set CLERK_SECRET_KEY and restart the server.");
export const ErrDatabaseUnavailable = new DomainError("database_unavailable", 503, "Database unavailable", "The database could not be reached.");
export const ErrAccountInactive = new DomainError("account_inactive", 403, "Account inactive", "This account cannot use HRAssistant.");
export const ErrAccountDeleted = new DomainError("account_deleted", 403, "Account deleted", "This account has been deleted and cannot be re-activated.");
export const ErrConflict = new DomainError("conflict", 409, "Conflict", "The request conflicts with the current state of the resource.");
export const ErrEmailConflict = new DomainError("email_conflict", 409, "Email conflict", "The email address is already in use.");
export const ErrAlreadySuspended = new DomainError("already_suspended", 409, "Already suspended", "This account is already suspended.");
export const ErrAlreadyActive = new DomainError("already_active", 409, "Already active", "This account is already active.");
export const ErrAlreadyVerified = new DomainError("already_verified", 409, "Already verified", "This candidate is already verified.");
export const ErrAlreadyDeleted = new DomainError("already_deleted", 409, "Already deleted", "This resource is already deleted.");
export const ErrReasonRequired = new DomainError("reason_required", 400, "Reason required", "A reason is required for this action.");
export const ErrNotRefundable = new DomainError("not_refundable", 409, "Not refundable", "This payment is not in a refundable state.");
export const ErrTierChangeBlocked = new DomainError("tier_change_blocked", 409, "Tier change blocked", "Cannot change the tier of a package with active entitlements.");
export const ErrCannotReviewOwn = new DomainError("cannot_review_own", 403, "Cannot review own", "You cannot review your own submission.");
export const ErrVerificationPending = new DomainError("verification_pending", 403, "Verification pending", "Your employer account is pending verification.");
export const ErrCategoryInUse = new DomainError("category_in_use", 409, "Category in use", "This category is in use and cannot be deleted.");
export const ErrDuplicatePackage = new DomainError("duplicate_package", 409, "Duplicate package", "A package with this name already exists.");
export const ErrDuplicateCategory = new DomainError("duplicate_category", 409, "Duplicate category", "A category with this name and type already exists.");
export const ErrInvalidBody = new DomainError("invalid_body", 400, "Invalid body", "The request body was invalid.");
export const ErrBodyTooLong = new DomainError("body_too_long", 400, "Body too long", "The request body exceeded the maximum length.");
export const ErrConfiguration = new DomainError("configuration_error", 500, "Configuration error", "A required configuration value is missing.");
export const ErrLastAdminProtection = new DomainError("last_admin_protection", 409, "Last admin protection", "Cannot revoke the last admin — at least one admin must remain in the system.");

export function toProblem(err: unknown): NextResponse {
  if (err instanceof DomainError) {
    if (err.httpStatus === 204) {
      return new NextResponse(null, { status: 204 });
    }
    if (err.httpStatus >= 500) {
      return problem(err.httpStatus, err.code, err.title, err.title);
    }
    return problem(err.httpStatus, err.code, err.title, err.message);
  }
  if (err instanceof Error) {
    if (err.name === "ZodError") {
      return problem(400, "invalid_request", "Bad request", err.message);
    }
    if (err instanceof SyntaxError) {
      return problem(400, "invalid_body", "Invalid body", "The request body was not valid JSON.");
    }
    return problem(500, "internal", "Internal error", "An unexpected error occurred.");
  }
  return problem(500, "internal", "Internal error", "An unexpected error occurred.");
}