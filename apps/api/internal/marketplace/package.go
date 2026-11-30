package marketplace

import "time"

// Package is a marketplace pricing tier (Bronze/Silver/Gold).
type Package struct {
	ID                 string
	Name               string
	Tier               string
	PackageType        string
	PriceCents         int32
	Currency           string
	DurationDays       int32
	ContactUnlockLimit int32
	Features           []string
	Active             bool
	CreatedAt          time.Time
	UpdatedAt          time.Time
}
