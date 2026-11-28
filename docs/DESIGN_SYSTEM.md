# Talent Link Design System

This describes the design foundation currently implemented in `apps/web`.

## Identity

- Forest green `#142D2B` for the public header, primary text, and primary actions.
- Warm ivory `#F5F1E8` for the page background.
- Muted copper `#C58B54` for focused calls to action and highlights.
- Sage `#547C72` for secondary positive accents.
- Charcoal `#242B30`, muted text `#626A6D`, white surfaces, and `#E5E0D6` borders.
- Inter Variable for interface text and Newsreader Variable for editorial headings. Both are packaged locally so builds do not fetch fonts from the network.

## Components and layout

- Global tokens and focus treatment: `apps/web/app/globals.css`.
- Public sticky header and responsive menu: `apps/web/components/SiteHeader.tsx`, `NavLinks.tsx`, and `SiteHeader.module.css`.
- Public homepage: `apps/web/app/page.tsx` and `page.module.css`.
- Shared editorial information page styling: `apps/web/app/public-info.module.css`.
- Marketplace listing cards expose distinct view-profile and employer save/remove actions.
- Existing form, card, dashboard, and marketplace styles remain in their route/component CSS Modules; redesign these incrementally to preserve working flows.

## Interaction guidance

- Keep visible controls connected to real routes or existing marketplace queries/actions.
- Use empty states instead of fabricated marketplace counts or candidate cards.
- Do not display a verification, payment, or entitlement state unless the existing data/provider confirms it.
- Keep layouts responsive and keep keyboard focus visible.
