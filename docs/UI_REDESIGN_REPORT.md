# UI Redesign Report

## 1. Summary

This pass moves beyond the original shared-token pass and restructures the key reference screens: candidate and employer dashboards now use the branded dashboard shell, the admin overview has a dedicated management dashboard layout, employer talent search uses the employer shell, and authenticated onboarding has a responsive two-column editorial layout. Shared auth/public chrome switches by route so account dashboards no longer render the public-site header/footer. Existing routes, server data, auth checks, form actions, validations, and payment workflows remain intact. Screens in the provided montage informed the layout; ratings and counts not supplied by real data remain omitted or explicitly unavailable rather than fabricated.

## 2. Design tokens

The app has no Tailwind configuration or shadcn theme file; its existing design system is CSS Modules backed by `apps/web/app/globals.css`. Tokens are centralized there, and existing aliases are retained so the page-specific pass can migrate incrementally without breaking routes or UI behavior.

| Token | Old value | New value |
| --- | --- | --- |
| Page background (`--bg`, `--color-ivory`) | `#f5f1e8` | `#FBF4E9` (`--color-background`) |
| Raised surface (`--bg-raised`, `--color-white`) | `#ffffff` | `#FFFFFF` (`--color-card`) |
| Heading/body text (`--ink`, `--color-charcoal`) | `#242b30` | `#1B2B24` headings, `#3C4A43` body |
| Muted text (`--ink-soft`, `--color-charcoal-soft`) | `#626a6d` | `#6B7A72` |
| Border (`--line`, `--color-border`) | `#e5e0d6` | `#E6DCCB` |
| Input border | Shared border `#e5e0d6` | `#DDD2BF` (`--color-input-border`) |
| Primary forest (`--green`, `--color-forest`, `--header`) | `#142d2b` | `#12402E` |
| Primary dark (`--green-dark`, `--color-forest-dark`) | `#0f2523` | `#0C2E21` |
| Active primary (`--blue`, `--pill`, `--color-sage`) | `#547c72` | `#1F5A42` |
| Primary soft (`--color-surface-muted`) | `#e6eee8` | `#E3F0E8` |
| Accent (`--clay`, `--orange`, `--color-copper`) | `#c58b54` | `#D9813A` |
| Accent hover | `#b07a45` in shared buttons/navigation | `#C46F2B` (`--color-accent-hover`) |
| Accent soft / surface tint | No shared tokens | `#FBEBD8` / `#F3EBDD` |
| Success (`--color-success`) | `#14643d` | `#2F9E5B` |
| Success soft / border | `#e8f7ef` / `#c3e6d2` | `#DDF0E3` / token-mixed success border |
| Warning (`--color-warning`) | `#b5651d` | Accent `#D9813A` |
| Warning soft / border | `#fef5e7` / `#f0dcb6` | `#FBEBD8` / token-mixed warning border |
| Info (`--color-info`) | `#2c5f8a` | Primary active `#1F5A42` |
| Danger (`--color-danger`) | `#8f3d3d` | Retained as `#8F3D3D` |
| Danger soft / border | `#fdecec`, `#fbeceb`, `#f6e7e5`, `#fdf0f0`, `#f0d3d1` | Token-mixed danger soft/border |
| Bronze / silver / gold tiers | No shared tier tokens; gold aliased to `#c58b54` | `#C57B3A` / `#8A8F94` / `#E0A526` |
| Star and rating text | Component-local `#f5b301` / `#8a6a12` | `#F2A33A` star / `#E0A526` label |
| Other local colors replaced | Portrait `#1e4b93`; card border `#cfc6b8`; home gradient `#f7f4ee` / `#efe8dc` | `#1F5A42`; `#E6DCCB`; `#FBF4E9` / `#F3EBDD` |
| Active navbar / Clerk colors | `#e6b77f`; `#1e4d42`; `#fffcf8` | Accent `#D9813A`; primary `#12402E`; card `#FFFFFF` |
| Button danger hover | `#7a3333` | Token-mixed danger hover |
| Card / input / button radius | `16px` / `8px` / `8px` via old scale | `14px` / `10px` / `8px` |
| Card / raised shadow | `0 2px 8px rgba(20,45,43,.08)` / `0 8px 24px rgba(20,45,43,.12)` | `0 4px 16px rgba(18,64,46,.08)` / `0 10px 30px rgba(18,64,46,.14)` |
| Focus ring | `3px` sage outline | `2px` primary at 25% opacity |
| Global background | Flat `--bg` | Cream base with a subtle top-left surface-tint radial gradient |

## 3. Typography changes

| Use | Old | New |
| --- | --- | --- |
| UI/body | Inter Variable, 16px base | Inter Variable, 15px base; labels 13px/600 and small text 12px |
| Display and section headings | Newsreader Variable, weight 560, shared `1.15` line height | Playfair Display via a global Google Fonts stylesheet, weight 700; H1 36–56px / 1.07, H2 32px / 1.1875, H3 22px / 1.27 |
| Buttons and controls | Inherited base size with varied weights | Inter, 600 weight; inputs 14px and buttons use 44px default height |

## 4. Shared components

| Component | File path | Change |
| --- | --- | --- |
| Logo | `apps/web/components/shared/Logo.tsx`, `Logo.module.css` | Added reusable two-person icon, Talent Link wordmark, and tagline for dark navigation surfaces. |
| PublicNavbar | `apps/web/components/SiteHeader.tsx`, `SiteHeader.module.css`, `NavLinks.tsx` | Refreshed the existing server-rendered public header, preserved account/menu logic, added dropdown chevrons, active underline, and mobile navigation styling. Kept `SiteHeader` as a compatibility export. |
| Route-aware chrome | `apps/web/components/RouteChrome.tsx`, `apps/web/app/layout.tsx` | Shows public, auth, or dashboard chrome according to existing route families; dashboard/admin pages no longer include the public navbar/footer. Updated global title, description, and cream theme color metadata. |
| AuthNavbar | `apps/web/components/shared/AuthNavbar.tsx`, `AuthNavbar.module.css` | Added a compact authentication header with the shared logo and login link. |
| DashboardShell | `apps/web/components/shared/DashboardShell.tsx`, `DashboardShell.module.css` | Added a 240px forest sidebar, active navigation state, pinned account navigation, account topbar, and a keyboard-managed slide-over menu with Escape handling and focus containment below 1024px. |
| Legacy management sidebar | `apps/web/components/ui/sidebar.tsx`, `sidebar.module.css` | Added the shared brand, forest navigation surface, breakpoint-aligned mobile drawer, expanded-state semantics, focus containment, and Escape handling for secondary admin pages. |
| StatCard | `apps/web/components/shared/StatCard.tsx`, `StatCard.module.css` | Added an icon-led white metric card with serif value and muted label. |
| SectionCard | `apps/web/components/shared/SectionCard.tsx`, `SectionCard.module.css` | Added a semantic section card with a serif heading, optional description/action, and content slot. |
| Button | `apps/web/components/ui/button.tsx`, `button.module.css` | Added `accent`, `outline`, and `soft` variants while retaining `secondary`, `ghost`, and `danger`; standard size now has a 44px minimum height. |
| Input | `apps/web/components/ui/input.module.css` | Styled shared labels, required marker, 44px input, placeholder, focus, and error states with design tokens. |
| Badge | `apps/web/components/ui/badge.tsx`, `badge.module.css` | Added verified and bronze/silver/gold tones; verified uses a check icon and success tokens, while tier badges show a crown with 15% tint. |
| Footer | `apps/web/components/SiteFooter.module.css` | Changed shared public footer to the forest surface with subdued light text. |
| Existing shared/page status and rating styles | `apps/web/components/Stars.module.css`, `Portrait.module.css`, `forms.module.css`, `EmployerOnboarding.module.css`, `TalentCard.module.css`, `ui/navigation.module.css`; `apps/web/app/candidate/dashboard/page.module.css`, `candidate/verification/page.module.css`, `employer/payments/payments.module.css`, `pricing/page.module.css`, `page.module.css` | Replaced local color literals with semantic design tokens without changing route behavior or page structure. |

## 5. Page-by-page changes

| Route | Previous structure | Updated structure | Sections and components |
| --- | --- | --- | --- |
| `/candidate/dashboard` | Standalone dashboard grid with a secondary sidebar | Branded fixed desktop sidebar, account topbar, cream content canvas | Existing profile completion, status and verification, quick actions, applications and database-backed stats retained and arranged as two-column cards. Profile views and employer interest remain at their existing values (currently zero in the data model); no sample ratings are introduced. |
| `/employer/dashboard` | Standalone dashboard grid | Same branded dashboard shell and responsive account topbar | Saved candidates, contacts, job listings, payments, access package, profile completion and quick actions retained; navigation now directs to the existing employer search route. |
| `/employer/search` | Search results with filters outside the app shell | Employer dashboard shell around existing filter and result layout | Existing filters, result count, candidate cards, save state, clear filters and empty state preserved. Filters collapse into the existing mobile drawer under 1024px. |
| `/admin` | Sidebar beside compact overview | Shared dashboard shell, overview heading, four metric cards and management destination grid | Existing access checks, fail-closed states, links and unavailable API metrics remain; metric placeholders stay as em dashes. |
| `/admin/*` | Existing management pages with the shared navigation component | Forest-green branded sidebar and responsive slide-over navigation | Existing management routes and their tables/forms/actions are untouched. |
| `/auth/[account]/continue` | Narrow, single-column heading and wizard | Responsive two-column photo-and-form composition with role-specific messaging | Existing candidate/employer onboarding components, eight candidate steps, three employer steps, and all handlers/state remain. Photo is decorative editorial context and uses descriptive alt text. |
| `/auth/[account]`, `/sign-in/*`, `/sign-up/*` | Existing authentication forms | Auth-specific dark navbar; content styles continue to inherit the shared tokens | Clerk and fallback auth logic are preserved. |
| `/talent/[id]`, `/pricing`, public pages | Existing content layouts | Shared cream/forest palette and component tokens remain; profile uses a flexible two-column layout and stacks below mobile breakpoint | Data-dependent profile facts and payment controls are retained. No fabricated reviews or profile metrics added. |

## 6. Responsive behavior

- Dashboard navigation becomes a keyboard-managed slide-over drawer below 1024px; the mobile trigger exposes expanded state and Escape closes the menu.
- Admin/candidate/employer metric grids use two columns between tablet and desktop and one column on narrow phones. Main cards switch to one column below 768px.
- Onboarding uses a side-by-side image/form layout on larger screens and stacks the image above the form on phones; form fields and review cards collapse to one column below 768px.
- Candidate profile stacks the profile and contact panels below 768px. Employer search filters switch to a drawer below 1024px.
- Focus-visible outlines and reduced-motion fallbacks remain enabled.

## 7. Files created / modified / deleted

**Created**
- `apps/web/components/RouteChrome.tsx`
- `apps/web/app/auth/[account]/continue/continue.module.css`
- `apps/web/public/images/kenyan-professional-team.png`
- `apps/web/components/shared/Logo.tsx`
- `apps/web/components/shared/Logo.module.css`
- `apps/web/components/shared/AuthNavbar.tsx`
- `apps/web/components/shared/AuthNavbar.module.css`
- `apps/web/components/shared/DashboardShell.tsx`
- `apps/web/components/shared/DashboardShell.module.css`
- `apps/web/components/shared/StatCard.tsx`
- `apps/web/components/shared/StatCard.module.css`
- `apps/web/components/shared/SectionCard.tsx`
- `apps/web/components/shared/SectionCard.module.css`
- `docs/UI_REDESIGN_REPORT.md`

**Modified**
- `apps/web/app/globals.css`
- `apps/web/app/layout.tsx`
- `apps/web/components/SiteHeader.tsx`
- `apps/web/components/SiteHeader.module.css`
- `apps/web/components/NavLinks.tsx`
- `apps/web/components/SiteFooter.module.css`
- `apps/web/components/Stars.module.css`
- `apps/web/components/Portrait.module.css`
- `apps/web/components/forms.module.css`
- `apps/web/components/EmployerOnboarding.module.css`
- `apps/web/components/TalentCard.module.css`
- `apps/web/components/ui/button.tsx`
- `apps/web/components/ui/button.module.css`
- `apps/web/components/ui/input.module.css`
- `apps/web/components/ui/badge.tsx`
- `apps/web/components/ui/badge.module.css`
- `apps/web/components/ui/navigation.module.css`
- `apps/web/app/page.module.css`
- `apps/web/app/pricing/page.module.css`
- `apps/web/app/candidate/dashboard/page.tsx`, `page.module.css`
- `apps/web/app/employer/dashboard/page.tsx`, `page.module.css`
- `apps/web/app/employer/search/page.tsx`, `page.module.css`
- `apps/web/app/admin/page.tsx`, `page.module.css`
- `apps/web/app/auth/[account]/continue/page.tsx`
- `apps/web/app/auth/[account]/page.tsx`, `auth.module.css`
- `apps/web/components/ui/sidebar.tsx`, `sidebar.module.css`, `stat-tile.module.css`
- `apps/web/components/shell.module.css`
- `apps/web/components/CandidateOnboarding.module.css`
- `apps/web/components/EmployerOnboarding.module.css`
- `apps/web/app/candidate/verification/page.module.css`
- `apps/web/app/employer/payments/payments.module.css`

**Deleted**
- None.

## 8. Placeholders and mismatches needing my decision

- Admin dashboard totals stay as em dashes because the current admin API exposes only the access-check endpoint used by this page.
- Candidate profile views and employer-interest counts are still zero because these metrics are not backed by the current marketplace query; the page does not substitute invented values.
- The montage depicts a dedicated payment-success screen, but the existing PayPal return flow redirects to `/pricing?subscribed=1`. That route and payment behavior were preserved; no new route or simulated payment state was added.
- Candidate onboarding has eight existing data-entry steps and employer onboarding has three; these are retained rather than shortening the workflow to match the montage's simplified sample.
- The generated onboarding editorial photo is a visual asset only; it does not imply verification or a real candidate account.

## 9. Not changed (logic preserved)

No database schema, Supabase/API queries, auth/role checks, RLS, server actions, form handlers, validation rules, state transitions, payment provider calls, redirects, or environment variables were changed. Existing route URLs and data-derived labels were retained. No fake ratings, review counts, verification status, or candidate identities were added.
