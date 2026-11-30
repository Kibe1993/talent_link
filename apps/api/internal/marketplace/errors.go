package marketplace

import "errors"

var (
	ErrNotFound       = errors.New("not found")
	ErrNotImplemented = errors.New("not implemented")
	ErrInvalidBody    = errors.New("invalid body")
	ErrBodyTooLong    = errors.New("body too long")
)
