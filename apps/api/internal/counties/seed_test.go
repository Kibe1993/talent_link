package counties

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestMigrationInsertsFortySevenCounties(t *testing.T) {
	path := filepath.Join("..", "..", "migrations", "00002_counties.sql")
	body, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	if got := strings.Count(string(body), "('"); got != 47 {
		t.Fatalf("county rows = %d, want 47", got)
	}
	if !strings.Contains(string(body), "'047', 'Nairobi'") {
		t.Fatal("Nairobi county is missing")
	}
}
