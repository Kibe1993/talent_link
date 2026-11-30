package envconfig

import (
	"errors"
	"os"
	"path/filepath"
	"testing"
)

func TestFindRepoRootFromApiDir(t *testing.T) {
	root, err := FindRepoRoot()
	if err != nil {
		t.Fatalf("FindRepoRoot: %v", err)
	}
	if _, err := os.Stat(filepath.Join(root, "apps")); err != nil {
		t.Fatalf("root has no apps/ dir: %v", err)
	}
	if _, err := os.Stat(filepath.Join(root, "package.json")); err != nil {
		t.Fatalf("root has no package.json: %v", err)
	}
}

func TestFindRepoRootNoMarker(t *testing.T) {
	tmp := t.TempDir()
	orig, _ := os.Getwd()
	t.Cleanup(func() { _ = os.Chdir(orig) })
	if err := os.Chdir(tmp); err != nil {
		t.Fatalf("chdir: %v", err)
	}
	_, err := FindRepoRoot()
	if !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("expected os.ErrNotExist, got %v", err)
	}
}

func TestLoadRootEnvPopulatesFromRootEnv(t *testing.T) {
	tmp := t.TempDir()
	rootDir := filepath.Join(tmp, "myrepo")
	appDir := filepath.Join(rootDir, "apps", "api")
	if err := os.MkdirAll(appDir, 0o755); err != nil {
		t.Fatalf("mkdir: %v", err)
	}
	if err := os.WriteFile(filepath.Join(rootDir, "package.json"), []byte("{}"), 0o644); err != nil {
		t.Fatalf("write package.json: %v", err)
	}

	envContent := "TEST_ENVCONFIG_KEY=from-file\n"
	if err := os.WriteFile(filepath.Join(rootDir, ".env"), []byte(envContent), 0o644); err != nil {
		t.Fatalf("write .env: %v", err)
	}

	orig, _ := os.Getwd()
	t.Cleanup(func() { _ = os.Chdir(orig) })
	if err := os.Chdir(appDir); err != nil {
		t.Fatalf("chdir: %v", err)
	}

	os.Unsetenv("TEST_ENVCONFIG_KEY")

	if err := LoadRootEnv(); err != nil {
		t.Fatalf("LoadRootEnv: %v", err)
	}
	if got := os.Getenv("TEST_ENVCONFIG_KEY"); got != "from-file" {
		t.Fatalf("expected from-file, got %q", got)
	}
}

func TestLoadRootEnvOSPrecedence(t *testing.T) {
	tmp := t.TempDir()
	rootDir := filepath.Join(tmp, "myrepo2")
	appDir := filepath.Join(rootDir, "apps", "api")
	if err := os.MkdirAll(appDir, 0o755); err != nil {
		t.Fatalf("mkdir: %v", err)
	}
	if err := os.WriteFile(filepath.Join(rootDir, "package.json"), []byte("{}"), 0o644); err != nil {
		t.Fatalf("write package.json: %v", err)
	}

	envContent := "TEST_ENVCONFIG_PREC=from-file\n"
	if err := os.WriteFile(filepath.Join(rootDir, ".env"), []byte(envContent), 0o644); err != nil {
		t.Fatalf("write .env: %v", err)
	}

	orig, _ := os.Getwd()
	t.Cleanup(func() { _ = os.Chdir(orig) })
	if err := os.Chdir(appDir); err != nil {
		t.Fatalf("chdir: %v", err)
	}

	t.Setenv("TEST_ENVCONFIG_PREC", "from-os")

	if err := LoadRootEnv(); err != nil {
		t.Fatalf("LoadRootEnv: %v", err)
	}
	if got := os.Getenv("TEST_ENVCONFIG_PREC"); got != "from-os" {
		t.Fatalf("OS value should win: expected from-os, got %q", got)
	}
}

func TestLoadRootEnvMissingFileIsNotError(t *testing.T) {
	tmp := t.TempDir()
	rootDir := filepath.Join(tmp, "myrepo3")
	appDir := filepath.Join(rootDir, "apps", "api")
	if err := os.MkdirAll(appDir, 0o755); err != nil {
		t.Fatalf("mkdir: %v", err)
	}
	if err := os.WriteFile(filepath.Join(rootDir, "package.json"), []byte("{}"), 0o644); err != nil {
		t.Fatalf("write package.json: %v", err)
	}

	orig, _ := os.Getwd()
	t.Cleanup(func() { _ = os.Chdir(orig) })
	if err := os.Chdir(appDir); err != nil {
		t.Fatalf("chdir: %v", err)
	}

	if err := LoadRootEnv(); err != nil {
		t.Fatalf("missing .env should not error: %v", err)
	}
}

func TestLoadRootEnvMalformedLineSkipped(t *testing.T) {
	tmp := t.TempDir()
	rootDir := filepath.Join(tmp, "myrepo4")
	appDir := filepath.Join(rootDir, "apps", "api")
	if err := os.MkdirAll(appDir, 0o755); err != nil {
		t.Fatalf("mkdir: %v", err)
	}
	if err := os.WriteFile(filepath.Join(rootDir, "package.json"), []byte("{}"), 0o644); err != nil {
		t.Fatalf("write package.json: %v", err)
	}

	envContent := "this is not a valid line\nTEST_ENVCONFIG_MALFORMED=valid-value\n"
	if err := os.WriteFile(filepath.Join(rootDir, ".env"), []byte(envContent), 0o644); err != nil {
		t.Fatalf("write .env: %v", err)
	}

	orig, _ := os.Getwd()
	t.Cleanup(func() { _ = os.Chdir(orig) })
	if err := os.Chdir(appDir); err != nil {
		t.Fatalf("chdir: %v", err)
	}

	os.Unsetenv("TEST_ENVCONFIG_MALFORMED")

	if err := LoadRootEnv(); err != nil {
		t.Fatalf("LoadRootEnv: %v", err)
	}
	if got := os.Getenv("TEST_ENVCONFIG_MALFORMED"); got != "valid-value" {
		t.Fatalf("expected valid-value, got %q", got)
	}
}

func TestLoadRootEnvCWDFallback(t *testing.T) {
	tmp := t.TempDir()
	if err := os.WriteFile(filepath.Join(tmp, "package.json"), []byte("{}"), 0o644); err != nil {
		t.Fatalf("write package.json: %v", err)
	}

	envContent := "TEST_ENVCONFIG_CWD=from-cwd-env\n"
	if err := os.WriteFile(filepath.Join(tmp, ".env"), []byte(envContent), 0o644); err != nil {
		t.Fatalf("write .env: %v", err)
	}

	orig, _ := os.Getwd()
	t.Cleanup(func() { _ = os.Chdir(orig) })
	if err := os.Chdir(tmp); err != nil {
		t.Fatalf("chdir: %v", err)
	}

	os.Unsetenv("TEST_ENVCONFIG_CWD")

	if err := LoadRootEnv(); err != nil {
		t.Fatalf("LoadRootEnv: %v", err)
	}
	if got := os.Getenv("TEST_ENVCONFIG_CWD"); got != "from-cwd-env" {
		t.Fatalf("expected from-cwd-env, got %q", got)
	}
}
