# HR Assistant developer manual

This manual is for the person maintaining the application. It describes the code that is in the repository, including the split between the website store and PostgreSQL. It is not linked from the public website.

The public guide is `apps/web/public/how-hr-assistant-works.pdf`, linked from the site footer. That file explains the product to candidates and employers. It does not describe source layout, schemas, or secrets.

Read these in order the first time. After that, use them as a reference.

| File | What it answers |
| --- | --- |
| [01-system-overview.md](01-system-overview.md) | What the system is, and which process owns which job |
| [02-technology-stack.md](02-technology-stack.md) | Libraries that are actually imported |
| [03-project-structure.md](03-project-structure.md) | Where to look in the tree |
| [04-application-architecture.md](04-application-architecture.md) | How a browser action reaches data |
| [05-frontend-architecture.md](05-frontend-architecture.md) | Next.js pages, server components, and CSS |
| [06-backend-architecture.md](06-backend-architecture.md) | Go startup, Chi, pgx, sqlc, Goose |
| [07-database-architecture.md](07-database-architecture.md) | PostgreSQL tables and the JSON store |
| [08-data-models-and-relationships.md](08-data-models-and-relationships.md) | Fields, keys, and who writes them |
| [09-authentication-and-authorization.md](09-authentication-and-authorization.md) | Clerk, roles, and what each role may do |
| [27-account-memberships.md](27-account-memberships.md) | Candidate and employer memberships, dashboards, and migration |
| [28-onboarding-and-matching-data.md](28-onboarding-and-matching-data.md) | Unified Clerk onboarding and the data saved for later matching |
| [10-candidate-registration-pipeline.md](10-candidate-registration-pipeline.md) | From Join as Candidate to a searchable profile |
| [11-employer-registration-pipeline.md](11-employer-registration-pipeline.md) | From Get Started to a paid employer |
| [12-talent-search-and-contact-access.md](12-talent-search-and-contact-access.md) | Search filters and the privacy gate |
| [13-subscription-and-payment-architecture.md](13-subscription-and-payment-architecture.md) | Periods, history, and when access turns on |
| [14-mpesa-integration.md](14-mpesa-integration.md) | Daraja STK push and the callback |
| [15-paypal-integration.md](15-paypal-integration.md) | Orders, capture, and the dollar conversion |
| [16-api-reference.md](16-api-reference.md) | Every Go route that exists |
| [17-file-storage-and-uploads.md](17-file-storage-and-uploads.md) | Photos, resumes, and the JSON file |
| [18-security-and-privacy.md](18-security-and-privacy.md) | What the server checks, and what it does not |
| [19-error-handling-and-validation.md](19-error-handling-and-validation.md) | How bad input and failed calls surface |
| [20-testing-and-quality-assurance.md](20-testing-and-quality-assurance.md) | What the automated tests cover |
| [21-development-workflow.md](21-development-workflow.md) | Commands, and the directory each one needs |
| [22-environment-configuration.md](22-environment-configuration.md) | Variable names and which process reads them |
| [23-deployment-and-production.md](23-deployment-and-production.md) | What is ready to deploy, and what is not |
| [24-maintenance-and-troubleshooting.md](24-maintenance-and-troubleshooting.md) | Failures already seen, and how to trace them |
| [25-future-development.md](25-future-development.md) | Known limits and a safe order for later work |
| [26-implementation-report.md](26-implementation-report.md) | What already worked, what changed, what is still open |

An implementation report for the subscription and documentation pass is in [26-implementation-report.md](26-implementation-report.md).

A printable copy of this whole manual, including account memberships, is `HR-Assistant-Developer-Manual.pdf` in this folder. It is not linked from the website.
