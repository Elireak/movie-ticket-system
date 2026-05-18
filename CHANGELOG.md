# CHANGELOG

All notable changes to this project are documented here.

## 2026-05-18

### Changed
- Removed thesis-related workspace artifacts from the project repository scope, including
  manuscript drafts, generated Word exports, reference/format files, thesis figures, and the
  thesis docx build script.
- Updated `.gitignore` so local env files remain ignored while `.env.example` can be
  committed, local reference snapshots/runtime uploads stay out of the GitHub upload, and
  backup zip files plus temporary logs are not staged.

### Docs
- Rewrote `docs/PROJECT_MEMORY.md` around the current runnable Next.js/MySQL application
  state and removed stale thesis workflow/status entries.

Validated: ran `npm.cmd run lint` successfully after the cleanup.

## 2026-05-03

### Added
- Added `docs/thesis-draft-function-module-structure.docx` as the latest Word export after
  refreshing the Chapter 4 function-module structure text, table, and figure source.

### Changed
- Renamed the old visible project branding to `云上影城` in the active Next.js app
  metadata/navigation and in the retained `movie-ticket-system` reference copy.
- Fixed admin movie/actor save and edit-form scrolling so the `管理员后台` intro panel is not
  hidden behind the sticky navigation after saving or opening an edit form.
- Added cinema-side screening search/status filtering and client-side pagination for
  screening, movie, and order management lists.
- Updated cinema screening edit/add actions to scroll to the form with top spacing, making
  the edit form visible instead of leaving the user at the previous list position.
- Relaxed admin movie add/edit requirements so only the movie name is mandatory; director,
  genre, duration, release date, score, description, box office, media, and actors can be
  left blank.
- Updated movie API/data normalization and public movie displays so blank optional movie
  fields are saved with safe defaults and render as missing information instead of failing
  or showing misleading zero-value metadata.
- Rewrote `docs/figures/function-modules.svg` as a clean UTF-8 Chapter 4 function-module
  structure diagram aligned with the four-module design: user-side, cinema-side, admin-side,
  and shared support modules.
- Synchronized `docs/thesis-draft.md` Table 4-1 and `docs/thesis-chapter-plan.md` with the
  same module names and subfunction wording used by the generated figure.

### Docs
- Updated `docs/PROJECT_MEMORY.md` with the new app brand, refreshed function-module figure,
  latest Word export, and validation status.

Validated: ran `npm.cmd run lint`; parsed `docs/figures/function-modules.svg` as SVG XML
with a 1280x900 viewBox; generated `docs/thesis-draft-function-module-structure.docx`;
parsed `word/document.xml` successfully, confirming 657 Word paragraphs and the
`docs/figures/function-modules.svg` source reference in the export. Confirmed the old exact
branding no longer appears in app source files or generated thesis-maintenance files.
For dashboard changes, ran `npm.cmd run lint` and `npm.cmd run build` successfully; confirmed
the existing local Next.js server is reachable at `http://localhost:3000` and `/cinema`
returns HTTP 200. Build still emits the existing non-blocking `baseline-browser-mapping`
stale-data warning. For optional movie-management fields, ran `npm.cmd run lint` and
`npm.cmd run build` successfully, then confirmed `http://localhost:3000/admin` returns
HTTP 200 from the local dev server; build still emits the same non-blocking
`baseline-browser-mapping` stale-data warning.

## 2026-05-02

### Added
- Added `docs/thesis-draft-abstract-revised.docx` as the latest Word export after
  shortening the thesis abstracts; `docs/thesis-draft.docx` could not be overwritten
  because it was locked by another process.
- Added `docs/thesis-draft-chapter1-revised.docx` as the latest Word export after
  completing the thesis introduction chapter and reference-list update.
- Added `docs/thesis-draft-citations-balanced.docx` as the latest Word export after
  redistributing thesis citations across chapters.
- Added `docs/thesis-draft-project-audited.docx` as the latest Word export after auditing
  thesis persistence descriptions against the current codebase.
- Added `docs/figures/system-architecture.svg` as the thesis system architecture diagram for
  Chapter 4.
- Added `docs/thesis-draft-architecture-figure.docx` as the latest Word export after linking
  the generated architecture diagram source in the thesis draft.
- Added `docs/figures/function-modules.svg` as the thesis function-module diagram for
  Chapter 4.
- Added `docs/thesis-draft-function-modules.docx` as the latest Word export after linking
  the generated function-module diagram source in the thesis draft.

### Changed
- Shortened the Chinese and English abstracts in `docs/thesis-draft.md` using
  `毕业论文.pdf` as a style reference, reducing feature-list and implementation-detail
  wording while keeping the background, system goal, core functions, technology stack,
  and validation conclusion.
- Revised Chapter 1 of `docs/thesis-draft.md` into a fuller introduction with
  background, significance, domestic/foreign research status, research content,
  thesis organization, and chapter summary supported by numbered citations.
- Updated the thesis reference list in `docs/thesis-draft.md` to 20 entries, prioritizing
  usable references from `2210702114-林寿烽-文献综述.doc` and retaining selected supporting
  sources for online ticketing, recommender systems, Next.js, MySQL, and Web security.
- Rebalanced citations in `docs/thesis-draft.md`: Chapter 1 now keeps only representative
  background/research-status citations, while technical, database, recommendation, payment,
  ticketing, and security references are placed in Chapters 2-6 where they support specific
  arguments.
- Revised persistence wording in `docs/thesis-draft.md`, `docs/thesis-chapter-plan.md`, and
  `README.md` to distinguish the logical database model from the current MySQL physical
  implementation (`id`, MySQL `JSON` `data`, and `updated_at` fields per entity table),
  avoiding the misleading impression that the project still uses local JSON file storage.
- Replaced the Chapter 4 architecture-figure placeholder in `docs/thesis-draft.md` with a
  reference to `docs/figures/system-architecture.svg`, and updated
  `docs/thesis-chapter-plan.md` to mark the figure as generated.
- Replaced the Chapter 4 function-module placeholder in `docs/thesis-draft.md` with a
  reference to `docs/figures/function-modules.svg`, and updated
  `docs/thesis-chapter-plan.md` to mark the figure as generated.

### Docs
- Updated `docs/PROJECT_MEMORY.md` to record the revised abstract style, latest Word
  export, validation status, and next thesis-review focus.
- Updated `docs/PROJECT_MEMORY.md` to record the completed Chapter 1 revision,
  literature-review reference reuse, latest Word export, and remaining thesis gaps.

Validated: extracted the sample abstract style from `毕业论文.pdf`; confirmed the revised
Chinese abstract has 464 non-whitespace characters and the English abstract has 218
words; generated `docs/thesis-draft-abstract-revised.docx`; parsed the docx package
and `word/document.xml` successfully, confirming 623 Word paragraphs. Extracted usable
text and references from `2210702114-林寿烽-文献综述.doc`; confirmed Chapter 1 has five
expected sections, the reference list has 20 numbered entries, citation numbers resolve
through `[20]`, generated `docs/thesis-draft-chapter1-revised.docx`, and parsed its
`word/document.xml` successfully, confirming 645 Word paragraphs. Rechecked citation
distribution after advisor-style review: Chapter 1 has 9 citation occurrences, Chapters 2-6
contain the remaining supporting citations, all 20 references are cited in the thesis body,
generated `docs/thesis-draft-citations-balanced.docx`, and parsed its `word/document.xml`
successfully, confirming 645 Word paragraphs.
Audited `src/lib/mysql.ts` and `src/lib/dataStore.ts`; confirmed the current project uses
MySQL tables with `id`, `data JSON`, and `updated_at` columns, not local JSON files; generated
`docs/thesis-draft-project-audited.docx`; parsed its `word/document.xml` successfully,
confirming 645 Word paragraphs and no remaining `集合表 + JSON 数据列` phrase in the export.
Validated `docs/figures/system-architecture.svg` as parseable SVG XML with a 1280x900
viewBox; generated `docs/thesis-draft-architecture-figure.docx`; parsed its
`word/document.xml` successfully, confirming 645 Word paragraphs and the figure source
reference in the exported document.
Validated `docs/figures/function-modules.svg` as parseable SVG XML with a 1280x900 viewBox;
generated `docs/thesis-draft-function-modules.docx`; parsed its `word/document.xml`
successfully, confirming 645 Word paragraphs and both Chapter 4 figure source references
in the exported document.

## 2026-04-30

### Added
- Added `docs/thesis-draft.md` as a full Chinese thesis draft for
  “融合个性化推荐的电影票务系统的设计与实现”, covering abstract, English
  abstract, seven main chapters, references, and acknowledgements.
- Added generated Word draft `docs/thesis-draft.docx` following the formatting
  requirements extracted from `Format.docx` where practical, including A4 margins,
  body font/line spacing, heading hierarchy, tables, footer page-number field, and
  an updateable table-of-contents field.
- Added `scripts/build-thesis-docx.ps1` to regenerate the Word draft from the
  Markdown source without requiring Python, Pandoc, or Word COM automation.
- Added `docs/thesis-draft-references-updated.docx` as the latest Word export
  after refreshing thesis references, because `docs/thesis-draft.docx` was locked
  by another process during regeneration.
- Added `docs/thesis-draft-nonofficial-refs.docx` as the latest Word export after
  replacing official documentation references with journal/conference/report-style
  sources.

### Changed
- Replaced the older reference list in `docs/thesis-draft.md` with mostly
  2023-2026 sources covering recent recommendation-system research, movie
  recommendation studies, online ticketing references, API security, software
  quality, and current official framework/database documentation.
- Revised `docs/thesis-draft.md` references again to avoid framework/database/API
  official documentation and keep at least 14 references; the current list contains
  18 mostly 2023-2025 non-official-document sources.

### Docs
- Updated `docs/PROJECT_MEMORY.md` to record the thesis draft workflow, generated
  artifacts, validation status, and remaining thesis-completion gaps.

Validated: generated `docs/thesis-draft.docx`; parsed the docx package and
`word/document.xml` successfully; confirmed 621 Word paragraphs and 26,682
non-whitespace source characters. Regenerated
`docs/thesis-draft-references-updated.docx` after the reference refresh and
parsed `word/document.xml` successfully, confirming 625 Word paragraphs.
Regenerated `docs/thesis-draft-nonofficial-refs.docx` after removing official
documentation references; confirmed 18 references in `docs/thesis-draft.md` and
parsed the docx successfully, confirming 627 Word paragraphs.

## 2026-04-29

### Changed
- Replaced `README.md` with an up-to-date project guide covering the current
  Next.js/MySQL architecture, user/cinema/admin workflows, personalized
  recommendations, signed ticket QR flow, environment setup, data persistence, and
  security notes.
- Removed root-level thesis/reference/format requirement files that were unrelated to
  the runnable movie-ticket project.

### Docs
- Updated `docs/PROJECT_MEMORY.md` to record the README refresh and repository cleanup.
- Added `docs/thesis-chapter-plan.md` to record the thesis chapter outline, section-level
  writing points, recommendation-module explanation, testing plan, and suggested figures/tables
  for the movie-ticket recommendation project.

Not run: documentation-only cleanup; no app code or runtime behavior changed.

## 2026-04-27

### Added
- Added account deactivation support with `User.status` / `deactivatedAt`, preserving
  historical records while marking cancelled accounts as inactive.
- Added self-service account cancellation endpoint `src/app/api/user/account/route.ts`,
  clearing the session after successful cancellation.
- Added admin-side account cancellation via `DELETE /api/admin/users/[id]`.
- Added signed ticket-token utility `src/lib/ticketToken.ts` based on HMAC-SHA256, used to
  produce tamper-resistant QR scan links for paid/collected/completed orders.
- Added ticket detail aggregation utility `src/lib/ticketDetails.ts` to unify order/movie/
  cinema/screening/seat payload assembly for ticket display endpoints.
- Added public ticket APIs:
  - `src/app/api/tickets/[token]/route.ts` for scanned-ticket detail payload
  - `src/app/api/tickets/[token]/qr/route.ts` for real scannable SVG QR generation.
- Added public scan landing page `src/app/tickets/[token]/page.tsx` to render movie name,
  play time, hall, seats, order status, and ticket availability after QR scan.
- Added ticket consume endpoint `src/app/api/tickets/[token]/consume/route.ts`:
  cinema/admin scan can mark eligible orders as `ticket_collected` with scope check and
  idempotent response for already-consumed tickets.
- Added client consume panel `src/components/TicketConsumePanel.tsx` on ticket detail page,
  supporting auto-consume and manual consume actions for cinema/admin operators.

### Changed
- Updated `src/app/api/orders/route.ts` to append `ticketToken` for ticket-usable statuses
  (`paid`/`ticket_collected`/`completed`) without changing existing order query behavior.
- Updated `src/app/orders/page.tsx` expanded-order section to show ticket QR, provide
  one-click electronic ticket detail link, and support real-world scan flow.
- Updated QR payload in `src/app/api/tickets/[token]/qr/route.ts` to embed
  `?consume=1`, enabling scan-to-consume behavior on operator devices.
- Updated `src/app/tickets/[token]/page.tsx` to pass scan context to consume panel so
  cinema-side scans can auto-trigger verification and refresh order status display.
- Renamed admin/cinema order-management fallback action from “出票” to “手动核销”
  and “已核销” while preserving the existing `ticket_collected` status transition.
- Updated movie detail reviews in `src/app/movies/[id]/page.tsx` with stable
  `#review-{id}` anchors, target-review scrolling/highlighting after async load, and a
  `我的评论` badge on comments authored by the current viewer.
- Updated `src/app/my-reviews/page.tsx` links so each review can navigate directly to its
  exact position on the target movie detail page.
- Updated `src/app/admin/page.tsx` management lists with per-section pagination and page-size
  controls for movie, actor, cinema verification, order, user, and cinema-info views.
- Updated admin order/user filter bars so search inputs and select filters stay on one row
  where space allows, and order status filtering no longer writes the selected status into
  the free-text search box.
- Updated account cancellation behavior in `src/lib/data.ts` so cancelled users are
  anonymized, blocked from login/session auth, and have account/email/phone identifiers
  released for re-registration.
- Updated `/profile` to expose direct account cancellation with confirmation, and updated
  admin user detail actions to replace role switching with account cancellation.
- Updated dependencies for QR support:
  - `qrcode` in `dependencies`
  - `@types/qrcode` in `devDependencies`.

### Fixed
- Fixed electronic ticket detail rendering by moving the poster `onError` fallback from
  the server page into client component `src/components/TicketPosterImage.tsx`, avoiding
  React Server Component event-handler serialization errors when opening ticket details.
- Fixed electronic ticket detail lookup in multi-process dev/server environments by
  refreshing persisted MySQL data before assembling ticket details, preventing stale
  in-memory order snapshots from reporting newly generated ticket links as missing.

### Docs
- Updated `docs/PROJECT_MEMORY.md` to record new QR ticket workflow and follow-up security
  note for production secret management.

Validated: `npm.cmd run lint`; `npm.cmd run build` (baseline-browser-mapping stale-data warnings only).

## 2026-04-26

### Changed
- Updated `src/app/cinema/page.tsx` order-user column to deep-link user identity to
  `/users/[id]` instead of plain text only.
- Updated `src/app/admin/page.tsx` to deep-link user identities in cinema verification,
  order management/detail, user management list, and user/cinema detail drawers.
- Kept safe fallback rendering for missing user ids so UI does not emit broken profile links.
- Redesigned auth pages `src/app/login/page.tsx` and `src/app/register/page.tsx` with a
  new cinematic visual language (custom typography, layered gradients, glass cards, and
  improved desktop/mobile layout hierarchy) while preserving existing auth behavior.
- Redesigned `src/app/profile/page.tsx` with a richer account dashboard layout, upgraded
  recharge/edit modals, and clearer visual grouping for identity/balance/action blocks.
- Updated `src/app/globals.css` with shared scene color variables, non-default base font
  stack, and reusable motion keyframes/classes used by the new auth/profile pages.
- Redesigned `src/components/Navbar.tsx` from the old purple style to a unified
  orange-slate navigation system with active-state links, refreshed desktop/mobile menus,
  and updated notification/user panels.
- Redesigned homepage `src/app/page.tsx` to a new cinematic layout (hero panel,
  upgraded card language, and recommendation summary display) while keeping recommendation
  and feedback behavior unchanged.
- Redesigned `src/components/MovieRanking.tsx` visual style to align with the new homepage
  and auth/profile design system without changing ranking logic.
- Redesigned movies list page `src/app/movies/page.tsx` with the same unified visual
  language (gradient scene, glass panels, upgraded filter/sort controls, and refreshed
  movie cards) while preserving filtering/sorting behavior.
- Updated movie detail page `src/app/movies/[id]/page.tsx` with refreshed cinematic styling
  across core sections (overview, trailer, reviews, screenings) without changing comment,
  reply, like, watch-status, or ticket-flow logic.
- Completed cinema dashboard visual refresh in `src/app/cinema/page.tsx`, including
  `AddScreeningForm` and `CinemaInfoManagement` view/edit states, so verification, screening,
  movie, order, and basic-info tabs now share the same orange-slate glass-card system.
- Started admin route visual-system rollout in `src/app/admin/page.tsx`: refreshed page
  skeleton/background, tab navigation, overview cards, major management tab headers/filters,
  table shells, and movie/actor edit forms to align with the new cinematic orange-slate UI.
- Continued `src/app/admin/page.tsx` visual rollout by refreshing order/cinema/user detail
  modals plus cinema-info edit modal (overlay, modal card, buttons, and form controls) so
  primary admin workflows now share a consistent glass-card modal language.
- Rolled back homepage/account-entry/profile UI to a simpler baseline in
  `src/app/page.tsx`, `src/app/login/page.tsx`, `src/app/register/page.tsx`,
  `src/app/profile/page.tsx`, `src/components/Navbar.tsx`, and
  `src/components/MovieRanking.tsx` by removing cinematic gradients/glass effects and
  restoring plain card/navigation/form styling while keeping existing business logic.
- Further aligned those pages toward the pre-2026-04-26 direction by restoring a purple
  top navigation style, removing the homepage `电影首页` hero section, and switching
  homepage/login/register/profile/ranking action accents from blue/orange to purple while
  preserving all existing recommendation/auth/profile behaviors.
- Reworked homepage/auth/profile/navigation/ranking UI again by using
  `movie-ticket-system` as a visual reference: restored gray-background + white-card layout
  rhythm, set primary accents to `#392f59/#4a3f6b`, matched card spacing/shadows/button
  proportions closer to the reference, and kept all current business logic/features intact
  (recommendation feedback, account login/register fields, profile edit/recharge/avatar,
  ranking tabs including user-rating tab).
- Updated validation scope config so reference-only folder `movie-ticket-system/**` is
  excluded from active app checks via `eslint.config.mjs` and `tsconfig.json`, preventing
  unrelated reference-code lint/type errors from blocking normal project validation.

### Docs
- Updated `docs/PROJECT_MEMORY.md` to reflect broader cross-page public profile linking
  coverage and revised follow-up gaps.
- Updated `docs/PROJECT_MEMORY.md` to record the new auth/profile UI baseline and related
  follow-up alignment work.
- Updated `docs/PROJECT_MEMORY.md` to record that the major cinema route has been moved to
  the refreshed visual system and that follow-up priority shifts to admin/shared UI tokens.
- Updated `docs/PROJECT_MEMORY.md` to reflect that admin visual refresh has started and
  remaining work is concentrated in admin detail modals plus shared component extraction.
- Updated `docs/PROJECT_MEMORY.md` to record that admin detail modals are now aligned and
  follow-up focus shifts to residual secondary panels plus UI primitive extraction.
- Updated `docs/PROJECT_MEMORY.md` to reflect that homepage/login/register/profile/nav/ranking
  have been rolled back to a simpler visual baseline.
- Updated `docs/PROJECT_MEMORY.md` to reflect the reference-aligned purple visual baseline
  sourced from `movie-ticket-system` while preserving current feature scope.

Validated: `npm.cmd run lint`; `npm.cmd run build` (baseline-browser-mapping stale-data warnings only).

## 2026-04-22

### Added
- Expanded demo data generation in `src/lib/data.ts` with richer seed targets for users,
  movies, screenings, orders, reviews, recommendation feedback, and actor bios.
- Added project skill `skills/doc-changelog-maintainer/` to enforce synchronized updates
  for `CHANGELOG.md` and `docs/PROJECT_MEMORY.md` after each repository change.
- Added `docs/PROJECT_MEMORY.md` as a compact project state snapshot for faster future
  sessions.
- Added public user profile API `src/app/api/public/users/[id]/route.ts` for exposing
  safe profile data plus review/reply counts without requiring login.
- Added public user profile page `src/app/users/[id]/page.tsx`, showing account info and
  all movie reviews published by that user.
- Added split rating fields on movie payloads (`webRating`, `userRating`,
  `userRatingCount`) via `src/app/api/movies/route.ts`,
  `src/app/api/movies/[id]/route.ts`, and recommendation responses from
  `src/app/api/recommendations/route.ts`.
- Added `account` support in the user model (with startup backfill for legacy records),
  enabling account/login identifier and display username separation.
- Added movie watch-status domain model (`want` / `watched`) across:
  `src/types/index.ts`, `src/lib/dataStore.ts`, and `src/lib/data.ts` with persistence,
  demo-data seeding, and API methods.
- Added new endpoint `src/app/api/movie-watch-status/route.ts` for querying and toggling
  movie watch status, including per-movie counts and current-user status.
- Added watch-status UI on movie detail pages (`src/app/movies/[id]/page.tsx`) with
  `想看` / `看过` actions and aggregate counts.
- Added watch-status sections (`Ta 想看` / `Ta 看过`) on public profile page
  `src/app/users/[id]/page.tsx`.

### Changed
- Updated contributor rules in `AGENTS.md` to require changelog and project-memory updates
  after any non-trivial change.
- Updated `src/app/movies/[id]/page.tsx` so review authors, reply authors, and reply targets
  are clickable and navigate to `/users/[id]` profiles.
- Updated `AGENTS.md` with a mandatory session bootstrap read order
  (`PROJECT_MEMORY -> CHANGELOG -> AGENTS -> skill`) to speed up each new Codex session.
- Updated rating presentation across core UI so web/admin rating and user/comment rating are
  explicitly separated on movies homepage, list page, detail page, and ranking card.
- Updated admin and cinema management wording from generic `评分` to `网页评分` where relevant.
- Updated `/movies` sorting controls to support independent user-rating sorting
  (`用户评分升序/降序`) in addition to web rating and box-office sorting.
- Kept backward compatibility for old list query parameter `sort=rating` by mapping it to
  `sort=webRating`.
- Updated homepage sidebar ranking component `src/components/MovieRanking.tsx` to add a
  dedicated user-rating ranking tab, aligned with the list-page split rating semantics.
- Updated login/register/profile flows to decouple account and username. Login now accepts
  account or email, registration captures account + optional nickname, and profile edit
  supports changing username.
- Updated `src/app/api/user/balance/route.ts` (PUT) to validate username uniqueness before
  profile updates.
- Updated review seed generation and startup normalization in `src/lib/data.ts` to remove
  leading `username:` prefixes and replace rigid templated phrasing with more conversational
  review text.
- Updated public user API `src/app/api/public/users/[id]/route.ts` to cleanly return
  user stats with corrected Chinese messages (removed garbled text).
- Updated all user-facing rating labels from `网页评分` to `评分` (including homepage,
  movies list/detail, ranking card, cinema/admin pages, and actor detail snippets).
- Updated admin order-management table (`src/app/admin/page.tsx`) to support horizontal
  scrolling and long-content wrapping so oversized order fields are not clipped.
- Updated `src/lib/data.ts` to auto-detect local media assets from
  `public/uploads/actors/` and `public/uploads/posters/` by name-based file mapping,
  then apply them to actors/movie posters during initialization and demo-data refresh.
- Updated admin media-maintenance UX in `src/app/admin/page.tsx`:
  added `仅看缺海报` / `仅看缺头像` filters and explicit `缺海报` / `缺头像`
  badges in movie/actor lists, so manual补图 workflows are faster without any crawl script.
- Updated movie-card score display copy to remove the `评分` word before admin score;
  cards now render star + numeric value only (e.g. `★8.6`) on homepage, ranking,
  and actor-related movie cards.

### Docs
- Introduced reference templates under
  `skills/doc-changelog-maintainer/references/` for changelog and project-memory format.

Validated: `npm.cmd run lint`; `npm.cmd run build`.
