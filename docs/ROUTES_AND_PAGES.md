# Routes and Pages

Current web routes found in `apps/web/app` on 28 November 2026:

| Route | Current role |
|---|---|
| `/` | Public homepage, category links, search, community testimonials |
| `/hire` | Talent search by keyword/category/field/qualification/county/availability; hidden profiles are excluded; employers can save candidates |
| `/find-talent` | Public route alias to `/hire` |
| `/talent/[id]` | Candidate profile preview and conditional access |
| `/get-hired` | Candidate profile creation/editing |
| `/get-started`, `/get-started/[account]` | Candidate/employer account onboarding |
| `/candidate/dashboard`, `/employer/dashboard` | Role-specific marketplace dashboards |
| `/admin` | Clerk authenticated admin-role gate; marketplace management operations remain unavailable |
| `/employer/saved` | Employer saved candidate list, persisted in the marketplace JSON store |
| `/employer/payments` | Employer payment history from recorded JSON payment records |
| `/jobs`, `/jobs/new` | Browse real JSON-backed job listings with keyword/category/county/work-type filters; create structured listings |
| `/find-work` | Public route alias to `/jobs` |
| `/packages`, `/checkout/[id]`, `/checkout/paypal/return` | Package and provider checkout flows |
| `/contact`, `/testimony` | Contact and member testimony forms |
| `/counties`, `/dashboard`, `/account` | API county reference, Clerk API identity view, marketplace account |
| `/about`, `/how-it-works` | Public informational pages added during the initial redesign slice |
| `/faq` | Current-feature FAQ; answers reflect implemented behavior and open dependencies |
| `/api/payments/mpesa` | M-Pesa callback route |
| `/media/photos/[id]`, `/media/resumes/[id]` | Protected marketplace media routes |
| `/sign-in/*`, `/sign-up/*` | Clerk sign-in and sign-up pages |

The public header keeps established destinations (`/hire`, `/jobs`, `/packages`) and links to `/about` and `/how-it-works`. Do not rename existing routes without preserving old links and integrations.
