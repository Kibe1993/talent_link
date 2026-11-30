/**
 * T5.5 — Tier enforcement bypass E2E tests.
 *
 * Requires: Playwright + TEST_DATABASE_URL + MARKETPLACE_SOURCE=api
 *
 * Verifies tier restrictions cannot be bypassed by direct API calls.
 *
 * Go handler tests in tier_bypass_test.go cover these scenarios at the API level.
 * This E2E test would cover the full browser flow.
 */