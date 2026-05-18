# Project Memory

Last updated: 2026-05-18

## Current Architecture
- Stack: Next.js App Router, TypeScript, React, Tailwind CSS v4, ESLint, MySQL.
- Visible application branding is `云上影城`; `package.json` remains
  `movie-ticket-system`.
- UI routes live in `src/app/**`, including movies, actors, cinemas, booking, orders,
  notifications, profile, public user profiles, ticket scan pages, cinema console, and
  admin console.
- Backend APIs are implemented with Next.js route handlers under `src/app/api/**`.
- Core domain/data orchestration is concentrated in `src/lib/data.ts`, with persistence
  adapters in `src/lib/dataStore.ts` and `src/lib/mysql.ts`.
- MySQL is the active store. `dataStore.ts` creates one table per entity type with `id`,
  `data JSON`, and `updated_at` fields, and seeds default data when the database is empty.
- Static files live under `public/**`. Runtime uploads live under `public/uploads/**`, are
  kept local and ignored by Git, and can still be used as media overrides during
  initialization when matching files exist.
- Documentation is now focused on the runnable application and maintenance workflow:
  `README.md`, `QUICK_START.md`, `docs/MYSQL_SETUP.md`, `CHANGELOG.md`, and this file.
- Thesis manuscripts, reference documents, generated Word exports, thesis figures, and the
  thesis export script have been removed from the repository workspace.

## Key Workflows
- Auth/session state is managed by `src/app/api/auth/**` and `src/contexts/AuthContext.tsx`.
- User identity separates `account` from editable display `username`; login accepts
  account/email.
- Account cancellation is soft-deactivation: identifiers are anonymized and released for
  re-registration, historical orders/comments remain attached to the old user id, and
  deactivated users cannot log in or pass session guards.
- Movie browsing, detail pages, comments, replies, watch intent/history, and review anchors
  are driven by `src/app/movies/**` and related review/watch-status APIs.
- Movie scoring distinguishes admin-maintained `webRating` from user-derived `userRating`.
  Movie list sorting and homepage ranking support web score, user score, and box office.
- Public user profiles are exposed through `src/app/api/public/users/[id]/route.ts` and
  rendered by `src/app/users/[id]/page.tsx`; major user-name surfaces deep-link there.
- Cinema management covers verification, cinema info editing, screenings, movie listings,
  and order handling, with search/filter/pagination in high-volume views.
- Admin management covers movie/actor maintenance, cinema verification, orders, users, and
  cinema information, with client-side pagination for large tables.
- Admin movie add/edit only requires a movie name. Optional metadata/media/cast fields can
  be blank and are normalized to safe defaults.
- Ticket purchase and order lifecycle are handled by booking, orders, screenings, refund,
  notification, and ticket APIs.
- Electronic tickets use HMAC-signed QR tokens. Public scan pages show ticket details, while
  cinema/admin operators can consume eligible orders through scoped ticket consume APIs.

## Recent Decisions
- Keep a richer built-in demo dataset so test accounts and business records are available
  by default in development.
- Keep MySQL as the current persistence truth; README and setup docs should not describe
  legacy JSON files as the primary store.
- Keep ticket QR links tamper-resistant via HMAC-signed tokens and centralize ticket detail
  assembly in shared lib utilities.
- Restrict ticket consume operations to operator roles (`cinema` / `admin`) and enforce
  cinema ownership checks before allowing `ticket_collected`.
- Keep backend order-list status controls as a manual 核销 fallback for scan/device failures,
  but label them as 核销 actions rather than 出票.
- Treat movie title as the only mandatory admin movie-management field; optional metadata
  should not block draft-like records from being saved.
- Use review-level hash anchors for comment entry points so personal review history can
  navigate to the exact comment.
- Keep admin list page-size limiting in the client for now, preserving existing API
  responses while preventing oversized dashboard renders.
- Prefer account cancellation over ad-hoc role switching in admin user management.
- Keep repository history focused on the application; thesis-related artifacts should stay
  outside the project repository unless the user explicitly reintroduces them.

## Latest Validation
- Validated: `npm.cmd run lint` passed on 2026-05-18 after removing thesis artifacts and
  updating ignore/documentation files.
- Previous validation: `npm.cmd run lint` and `npm.cmd run build` passed after the
  admin/cinema dashboard changes and optional movie-management field changes. The build
  reported the known non-blocking `baseline-browser-mapping` stale-data warning.

## Known Gaps
- No unified automated test suite command exists in `package.json` (`npm test` is absent).
- Username-to-profile links cover movie comments and major admin/cinema workflows, but some
  secondary user-name surfaces remain plain text.
- A few secondary admin sub-panels still use older styling patterns; visual language across
  routes is currently mixed.
- Build output can still show recurring `baseline-browser-mapping` stale-data warnings.
- Watch-status actions are currently exposed on movie detail pages; list/card quick actions
  are not yet provided.
- Automatic web crawling for actor/poster sources is not part of runtime flow; current media
  maintenance expects local files in upload folders.
- Registration/profile validate username uniqueness, but account format policy can be
  further hardened.
- Production environment should explicitly configure `TICKET_QR_SECRET`; the current
  fallback secret is only for local/dev convenience.
- Current consume semantics are single-step (`paid` -> `ticket_collected`); if future
  business needs include staged check-in/audit trail, dedicated consume logs are needed.

## Next Priority Items
1. Decide a single cross-route visual direction and converge shared components/tokens.
2. Finish residual `admin` secondary-panel styling and then move to other secondary pages.
3. Decide and standardize whether all remaining username render points should link to
   `/users/[id]` or stay plain text by role/context.
4. Add a profile page section for the user's recent replies if product requires it.
5. If required by business flow, add cinema-side scan-and-核销 tooling so ticket scanning can
   directly complete pickup status updates in operation consoles.
