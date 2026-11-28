# Testing

## Current commands

Run from the repository root:

```powershell
npm run lint:web
npm run test:web
npm run build --prefix apps/web
npm run test:api
```

The web suite is Vitest; the API suite is Go's `go test`.

## Latest run

On 28 November 2026, after the initial design and production sandbox guard changes:

- ESLint: passed.
- Vitest: 4 files and 23 tests passed.
- Go tests: passed across all API packages.
- Next production build: passed, including TypeScript and route generation.

The Vitest config emits an existing warning about native config loading. npm install reported 8 moderate dependency advisories; no automatic audit fix was applied.

## Coverage gaps

There are no end-to-end browser journeys, payment-provider integration tests, responsive visual tests, Go marketplace endpoints, or production database marketplace tests yet.
