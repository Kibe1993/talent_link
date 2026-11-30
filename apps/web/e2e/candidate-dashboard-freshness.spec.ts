/**
 * T5.1 — Candidate dashboard data freshness E2E test.
 *
 * Requires: Playwright + TEST_DATABASE_URL + MARKETPLACE_SOURCE=api
 *
 * Steps:
 * 1. Seed an employer and a candidate in the test database
 * 2. Log in as the employer and view the candidate's profile (triggering a profile view event)
 * 3. Log in as the candidate and open their dashboard
 * 4. Assert the "Profile views" count is 1 (real, from profile_views)
 * 5. Have the employer save the candidate
 * 6. Refresh the candidate dashboard and assert "Shortlisted" count is 1
 *
 * This test is a placeholder — install Playwright (@playwright/test) to run it.
 */