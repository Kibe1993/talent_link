/**
 * T5.3 — Unlock and message flow E2E test.
 *
 * Requires: Playwright + TEST_DATABASE_URL + MARKETPLACE_SOURCE=api
 *
 * Steps:
 * 1. Seed an employer with a Bronze entitlement (5 unlocks)
 * 2. Navigate to a candidate profile and click "Unlock Contact"
 * 3. Assert the candidate's phone and email are revealed
 * 4. Navigate to /employer/messages, compose a message, and send it
 * 5. Log in as the candidate and assert the message appears with unread indicator
 * 6. Open the message and assert it's marked as read
 * 7. As the employer, attempt to unlock a 6th candidate → 403 unlock_limit_reached
 *
 * This test is a placeholder — install Playwright (@playwright/test) to run it.
 */