# Maintenance and troubleshooting

| Symptom | Cause | What to do |
| --- | --- | --- |
| `go: cannot find main module` | Command ran in `apps` or the repo root | `cd apps\api` then `go run ./cmd/api` |
| `DATABASE_URL is required` | `.env` is not in the working directory, or godotenv rejected the file | Put the API variables in `apps/api/.env`. Remove any PowerShell `$env:` line. That line makes the parser fail and the load error is ignored |
| API exits on the webhook secret | Value is not a `whsec_` secret | Use the signing secret from the Clerk webhook endpoint, or leave it empty |
| `/ready` is 503 | Neon refused the pool | Direct host, password, `sslmode=require` |
| Counties page says the API is down | Website cannot reach `NEXT_PUBLIC_API_URL` | Start the Go process and restart Next after changing `.env.local` |
| Sign In does nothing useful or shows the old form | Clerk keys missing in `apps/web/.env.local` | Both keys, then restart Next |
| `SignedOut is not available` | Old client component | Use server `Show when="signed-out"` as the header does |
| Profile stays locked after Pay | Payment is still pending, failed, cancelled, or past `expiresAt` | Read the payment and subscription objects in `store.json` |
| Second employer confirmed a sandbox payment | Should be impossible | `completeSandbox` checks `userId`. If it happened, treat it as a bug and add a test |
| Port 3000 in use | Another Next process | Stop it, or pass `-p 3001` |
| Resume 403 | `canRevealPrivate` failed | Confirm role, `subscribed`, and `expiresAt` on the viewer, not the button state |

Logs for the API are the JSON lines in that terminal. Website logs are the Next terminal. Neither should contain `DATABASE_URL`.

Back up `store.json` and `uploads` before deleting them. The next request reseeds sample profiles when the file is missing.
