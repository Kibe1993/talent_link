package marketplace

import (
	"context"
	"strings"
)

// PackageRepository reads marketplace packages.
type PackageRepository interface {
	ListActive(ctx context.Context) ([]Package, error)
}

// PackagesService applies business rules over the package repository.
type PackagesService struct {
	repo PackageRepository
}

func NewPackagesService(repo PackageRepository) *PackagesService {
	return &PackagesService{repo: repo}
}

// List returns all active packages sorted by tier.
func (s *PackagesService) List(ctx context.Context) ([]Package, error) {
	packages, err := s.repo.ListActive(ctx)
	if err != nil {
		return nil, err
	}
	if packages == nil {
		packages = []Package{}
	}
	return packages, nil
}

// tierFromName derives the tier slug from the package name.
// "Bronze" -> "bronze", "Silver" -> "silver", "Gold" -> "gold".
func tierFromName(name string) string {
	return strings.ToLower(name)
}
