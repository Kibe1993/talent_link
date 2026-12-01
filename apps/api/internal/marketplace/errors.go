package marketplace

import "errors"

var (
	ErrNotFound       = errors.New("not found")
	ErrNotImplemented = errors.New("not implemented")
	ErrInvalidBody    = errors.New("invalid body")
	ErrBodyTooLong    = errors.New("body too long")

	ErrConflict              = errors.New("conflict")
	ErrValidation            = errors.New("validation")
	ErrAlreadySuspended      = errors.New("already suspended")
	ErrAlreadyVerified       = errors.New("already verified")
	ErrAlreadyActive         = errors.New("already active")
	ErrAlreadyDeleted        = errors.New("already deleted")
	ErrReasonRequired        = errors.New("reason required")
	ErrNotRefundable         = errors.New("not refundable")
	ErrDuplicatePackage      = errors.New("duplicate package")
	ErrDuplicateCategory     = errors.New("duplicate category")
	ErrHasActiveEntitlements = errors.New("has active entitlements")
	ErrTierChangeBlocked     = errors.New("tier change blocked")
	ErrCannotSuspendSelf     = errors.New("cannot suspend self")
	ErrCannotReviewOwn       = errors.New("cannot review own")
	ErrCategoryInUse         = errors.New("category in use")
	ErrAlreadyProcessed      = errors.New("already processed")
)
