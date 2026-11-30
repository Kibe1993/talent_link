package envconfig

import (
	"log/slog"
	"os"
	"path/filepath"
	"regexp"
	"strings"

	"github.com/joho/godotenv"
)

var validLine = regexp.MustCompile(`^\s*[A-Za-z_][A-Za-z0-9_]*\s*=`)

// FindRepoRoot walks upward from the current working directory and returns the
// first ancestor that contains both an "apps" subdirectory and a "package.json"
// file. It falls back to a ".git" directory marker. If no marker is found
// before the volume root, it returns a wrapped os.ErrNotExist.
func FindRepoRoot() (string, error) {
	cwd, err := os.Getwd()
	if err != nil {
		return "", err
	}
	dir := cwd
	for {
		if isRepoRoot(dir) {
			return dir, nil
		}
		if hasGitMarker(dir) {
			return dir, nil
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			return "", os.ErrNotExist
		}
		dir = parent
	}
}

func isRepoRoot(dir string) bool {
	if _, err := os.Stat(filepath.Join(dir, "apps")); err != nil {
		return false
	}
	if _, err := os.Stat(filepath.Join(dir, "package.json")); err != nil {
		return false
	}
	return true
}

func hasGitMarker(dir string) bool {
	info, err := os.Stat(filepath.Join(dir, ".git"))
	if err != nil {
		return false
	}
	return info.IsDir()
}

// LoadRootEnv resolves the repository root and loads the root .env file without
// overriding variables already set in the OS environment. If the root cannot be
// resolved it falls back to the current working directory. A missing .env file
// is not an error. After loading the root .env, it also loads a CWD .env as a
// non-overriding fallback for backward compatibility.
func LoadRootEnv() error {
	root, err := FindRepoRoot()
	if err != nil {
		slog.Warn("config.env.root.unresolved", "err", err)
		cwd, cwdErr := os.Getwd()
		if cwdErr != nil {
			return cwdErr
		}
		root = cwd
	}

	envPath := filepath.Join(root, ".env")
	if _, err := os.Stat(envPath); err != nil {
		if !os.IsNotExist(err) {
			slog.Error("config.env.load.failed", "path", envPath, "err", err)
			return err
		}
		slog.Info("config.env.file.missing", "path", envPath)
	} else {
		count, loadErr := loadEnvFile(envPath)
		if loadErr != nil {
			slog.Error("config.env.load.failed", "path", envPath, "err", loadErr)
			return loadErr
		}
		slog.Info("config.env.loaded", "path", envPath, "count", count)
	}

	cwd, _ := os.Getwd()
	cwdEnv := filepath.Join(cwd, ".env")
	if cwdEnv != envPath {
		if _, err := os.Stat(cwdEnv); err == nil {
			count, loadErr := loadEnvFile(cwdEnv)
			if loadErr != nil {
				slog.Warn("config.env.load.failed", "path", cwdEnv, "err", loadErr)
			} else {
				slog.Info("config.env.fallback.loaded", "path", cwdEnv, "count", count)
			}
		}
	}

	return nil
}

// loadEnvFile reads the file at path, skips malformed lines, parses the
// survivors with godotenv, and applies them without overriding existing OS
// variables. Returns the number of variables applied.
func loadEnvFile(path string) (int, error) {
	content, err := os.ReadFile(path)
	if err != nil {
		return 0, err
	}

	lines := strings.Split(string(content), "\n")
	validLines := make([]string, 0, len(lines))
	for i, line := range lines {
		trimmed := strings.TrimSpace(line)
		if trimmed == "" || strings.HasPrefix(trimmed, "#") {
			validLines = append(validLines, line)
			continue
		}
		if !validLine.MatchString(line) {
			slog.Warn("config.env.line.skipped", "path", path, "line", i+1)
			continue
		}
		validLines = append(validLines, line)
	}

	parsed, err := godotenv.Parse(strings.NewReader(strings.Join(validLines, "\n")))
	if err != nil {
		return 0, err
	}

	applyWithoutOverride(parsed)
	return len(parsed), nil
}

// applyWithoutOverride sets each variable in the OS environment only if it is
// not already present, preserving OS-supplied precedence.
func applyWithoutOverride(vars map[string]string) {
	for key, value := range vars {
		if _, ok := os.LookupEnv(key); ok {
			continue
		}
		_ = os.Setenv(key, value)
	}
}
