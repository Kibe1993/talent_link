/**
 * T5.6 — Responsive UI tests for new pages.
 *
 * Requires: Playwright + TEST_DATABASE_URL + MARKETPLACE_SOURCE=api
 *
 * Tests all new and modified pages at 360/640/768/1024/1280px:
 * - /candidate/dashboard (with messages indicator)
 * - /employer/dashboard (with real unlocked count)
 * - /employer/dashboard/analytics (with trend chart)
 * - /employer/messages, /employer/messages/[id]
 * - /candidate/messages, /candidate/messages/[id]
 *
 * Confirms no horizontal overflow, nav collapses on mobile,
 * compose form stacks, trend chart resizes.
 */