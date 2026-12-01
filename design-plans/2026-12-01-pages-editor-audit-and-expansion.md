# Everfall Limited Watcher: complete editorial control and protected publishing

Prepared December 1, 2026. Status: audit and implementation plan only.

Written against local HEAD `3f20ec41253af0e761363ddc33ef1c1bd9c8d662` plus the existing working-tree changes inspected during this audit. GitHub `master` was independently checked at `ecd58aa9eb7115eeb4b60735aefda004ce43f312`; its one additional commit concerns configurable Discord activity phases and matches the subject of the existing local changes. No checkout, merge, application changes, deployment, production save, or Discord message was performed for this report.

This updates the implementation direction in `2026-11-28-content-control-and-legal-roadmap.md`. That document's initial findings describe its historical baseline; its implementation-progress section records improvements already delivered. Do not implement obsolete findings without rechecking current source.

## Recommended outcome

Expand the existing Pages editor into the owner's control center for website content, modules, navigation, account menus, appearance, publication, and content health. Keep monitoring, historical records, Discord authorization, notification delivery, and server configuration under their existing operational owners.

The most urgent change is protected publishing: visitors should receive a complete, validated, owner-published website configuration even when D1 cannot be read. Live data may become unavailable, but that must not replace the owner's copy and layout with generic defaults.

Build on React, TanStack Query/Router, the existing shadcn/ui primitives, PublicLayout, AppShell, VehicleCard, and current page renderers. This is an extension of the product, not a replacement website or a separate general-purpose CMS.

## Audit method and limits

Traced routes from `src/web/router.tsx` into public and authenticated layouts; inspected the Pages editor, normalizers, public presentation API, D1/KV presentation persistence, public archive snapshot, monitoring state model, navigation/account menu owners, legal compositions, overview/monitor reports, variable definitions, and existing tests.

This is a source audit with the owner's reported limitations as UX evidence. It does not establish production's currently saved content, the cause of a particular live outage, actual quota usage, deployment success, or browser layout quality. No authenticated production journey or injected-outage rehearsal was run. Existing test files were inspected, not executed. There are no application changes to validate in this deliverable.

## Design language

- Audited surface: website editorial administration and its published public/member surfaces.
- Design sources: repository AGENTS.md; the actual shared primitives, layouts, page presets, and renderers.
- Documented decisions: neutral dark Zinc, full product title, semantic status colors, Lucide icons, legal links in the footer, existing React/shadcn-admin architecture.
- Governing owners and consumers: AdminPagesPage, presentation/siteContent/pageSections models, PublicLayout, AppShell, UserAccountMenu, AppSidebarNavigation, public page compositions, and presentation read/write APIs.
- Explicit exceptions: None documented.

## What is currently in place

| Surface | Existing controls or behavior | Remaining scope |
| --- | --- | --- |
| Pages editor | Shared content, Home, Features, About, Privacy, Terms; per-page change tracking, reset, unsaved navigation protection, retry after failed saves | No unified all-route content inventory or complete website shell editor |
| Home | Hero messages and animation, badges, main copy/buttons, five built-in block ordering/toggles, feature cards, spacing/alignment/surfaces, scheduled-check visibility and label | Monitoring card wording, state descriptions, individual telemetry arrangement, timestamp formats, several listing/filter/error labels |
| Features | Eleven built-in block types, visibility/order, copy/cards/icons, layouts, extra editable static text, links and extra sections | Additional text uses numbered keys; special preview components still have their own presentation concerns |
| About | Header, mission, workflow, architecture/disclaimer, copy/buttons/layouts | Creator contact placement remains outside the ordered built-in section model, although its heading/visibility are shared controls |
| Extra sections | Up to 16 plain-text sections per supported page, with icon, CTA, visibility, order within that collection, alignment, surface, spacing, width, icon size, button style | Always appended after built-in content; cannot insert between built-ins or add an independent live feature module |
| Shared content | Expected check interval, footer text, creator footer/contact visibility and contact heading, History/Server Manager/Changelog heading and description | Header, footer links, account menu, application labels, navigation style and defaults |
| Privacy and Terms | Dedicated legal model, editable clauses, 24-clause limit, 12,000-character clause-body limit, metadata/contact fields, explicit review/publish, server validation | Public routes still inject two extra notices not passed to editor preview; no durable legal revision workflow |
| History and listing details | Shared heading/description, existing listing metadata/image editors and stock/history behavior | Filters, detail labels, empty/error wording, display presets are not comprehensively in Pages |
| Server Manager | Shared heading/description; substantial existing server, notification, widget and automation controls | Settings/help/empty/error copy and dashboard composition remain code-owned |
| Changelog | Shared heading/description plus separate release-note editor and generated release catalog | Keep release records in that existing workflow; add layout and shared-label controls without duplicating records |
| Public navigation/footer | Desktop/mobile layouts, fixed destinations and labels; editable footer statement | No administrator link list, grouping, order, responsive mode, or navigation appearance controls |
| Account menu | Discord profile banner/avatar/name/tag, fixed Changelog/Dashboard/History/Admin/logout actions | No owner configuration of those rows, profile presentation, grouping or destinations |
| Authenticated sidebar/search | Fixed GENERAL/OVERVIEW/GROUPS navigation; session preferences for sidebar/view density and width | Preferences are distinct from editable sitewide defaults; search and sidebar need shared configuration |
| Admin pages | Overview, Servers, Embeds, Monitor, Dispatch, Testing, Images, Bot, Widgets, Metadata, Pages, Release Notes; Hero compatibility route | No complete owner-facing copy registry or configurable overview composition |
| Reporting | Listing/server/widget counts, bot status, recent delivery errors/logs; monitor checks, success/failure summaries, log inspection | No publishing dashboard, fallback-source visibility, editorial coverage report, or complete historical reporting model |

Primary evidence: `src/web/features/admin/AdminPagesPage.tsx`, `PageExtensionsEditor.tsx`, `src/shared/presentation.ts`, `siteContent.ts`, `pageSections.ts`, `legalContent.ts`, and each corresponding route/component.

Important corrections to the older baseline: plain page text now preserves an empty string in `sanitizePlainPageText`; legal routes now call `normalizeLegalPageContent` rather than the old locked-clause list path. Existing legal tests cover editable clauses, blank text, D1 round trips, publication validation and no Discord calls. Those improvements must be preserved. Some renderer-level `||` fallbacks still restore labels, such as the scheduled-check label and primary CTA, so blank/hidden/missing behavior still needs a field-by-field contract.

## Three central editorial findings

These are requested capability gaps, not claims that the current implementation violates an unstated design specification.

| # | Problem | Evidence | Proposed change | Scope | Confidence |
| --- | --- | --- | --- | --- | --- |
| 1 | The editor does not own the complete module presentation the owner wants to edit | HomePageSections renders fixed Store Monitoring, Last check, Last verified, history-pending and filter/error labels; HomePageContentConfig exposes only part of that presentation | Put module copy, allowed appearance and state presentation in one typed module definition consumed by editor and renderer | Home first; reusable public modules next | High, source-confirmed |
| 2 | Website navigation and account menus cannot be configured through Pages | PublicLayout has separate fixed desktop/mobile links; UserAccountMenu has fixed rows; AppSidebarNavigation exports fixed lists consumed by InterfaceTools | Use one validated navigation/action catalog with placement-specific configuration | Public header/footer, account menu, sidebar and search | High, source-confirmed |
| 3 | Extra sections cannot be placed freely among existing content | PageExtensionsEditor explicitly describes appended content; page renderers call PublicExtraSections after their built-in order loop | Migrate to one ordered section-instance list retaining all current sections and IDs | Home, Features, About; future editorial pages | High, source-confirmed |

Improve first: give the full website presentation a durable published owner. Otherwise richer editing still leaves the owner's work dependent on a successful content read. The module model is the first editor capability to add after that protection.

## Reliability findings

`getPresentationConfig` in `src/kv.ts:2287` reads D1 whenever a DB binding exists. The KV path is an alternative when D1 is absent, not a catch-and-fallback path when D1 throws. D1-backed presentation saves do not maintain a complete published R2 website snapshot.

`GET /api/public/presentation` in `src/api.ts:618` checks an edge cache, reads the presentation bundle, and caches the result for 45 seconds. That is useful for load reduction but is not a durable publication store.

`useSiteContent.ts` returns `DEFAULT_SITE_CONTENT` when query data is absent. HomePage similarly selects built-in home defaults when presentation data is absent. A fresh session can therefore show built-in content during initial loading or failed reads. An existing tab may retain previously fetched query data, but `src/web/main.tsx` configures an in-memory QueryClient, not a durable publication guarantee.

There ARE existing outage protections: public home listings can use `src/publicArchiveSnapshot.ts`, which deliberately stores a capped set of public sold-out records; heartbeat paths can use saved monitoring/release-queue timing; release delivery has a separate continuity path. These solve different problems and do not preserve the entire website presentation. Reuse their separation of public data and operational state, not their payloads as a replacement content store.

The evidence supports the reported failure mechanism, but does not prove that a specific production incident was caused by D1 quotas. That needs dated runtime/provider evidence.

## The proposed editor experience

Use a short top-level organization: Pages, Navigation, Appearance, Publishing, Overview. Shared content is a clearly named area, not another nearly identical form. Keep operational controls in their current admin areas and link to them where necessary.

For a page: choose the page, select a section from its ordered outline, and edit three compact groups: Content, Appearance, States. Keep a preview beside the inspector on desktop; use an explicit Preview action on mobile. Reordering gets keyboard-accessible move controls whether or not drag-and-drop is added.

Content: heading, optional supporting text, icons, buttons, audience and visible fields. Appearance: compact/standard/spacious, width, alignment, approved card/list/inline layout, surface, columns and emphasis. States: choose a state, edit its title/message, and preview it immediately. Most sections will not need a States group.

Use labels such as "Last check label", "Show successful check time", "Unavailable message", and "Add module". Replace numbered/truncated source-copy labels with names describing the actual field. Help is brief and contextual. Advanced options stay collapsed.

Draft edits autosave privately. A separate Publish action applies the reviewable change set to visitors. Show "Draft saved", "Published", "Saving failed", and "Publication needs repair" only when those outcomes are confirmed. A current non-legal autosave publishes immediately; changing that to private autosave is a deliberate workflow migration, not merely renaming a button.

## Module and state control

Initially offer modules backed by existing features: text, CTA, feature cards, store-check timing, store-monitor health, latest drops, saved archive, Discord announcement/widget preview, creator contact, workflow, release-note summary, FAQ and selected public statistics. Public statistics are limited to approved public aggregates. Private server totals/delivery details remain admin-only unless explicitly published through a reviewed projection.

Each instance gets a stable ID, module type/version, configuration, enabled state, audience, responsive overrides and a place in the page's section order. Permit duplicates only where the module supports them. Keep data fetching shared: adding two status cards must not double polling or trigger two scans.

For home telemetry, split expected cadence, latest check attempt, latest successful verification, and monitor status into separately configurable modules or fields. Allow a compact row, cards, stacked detail or summary display. The owner can rename/rearrange/hide a module; the underlying state and timestamps remain truthful.

Use existing state IDs from `src/shared/storeMonitoring.ts`: monitoring_pending, verification_successful, verification_blocked, data_stale. Add presentation-only loading/refreshing and history-pending overlays without changing monitoring semantics. Bot health is separate from storefront verification. Unavailable, unknown and offline are not interchangeable.

Example editable message: "Checked {last_checked_relative}. Expected every {check_interval}." Insert values using a searchable picker with human labels, a sample, and formatting choices. Start with public values such as site title, expected interval, last attempt, last verified, saved archive time, public listing counts and current monitoring label.

`src/shared/variables.ts` already provides a Discord-oriented registry; Rich Presence has its own registry and phases. Reuse proven formatting concepts while adding explicit website scopes and server-projected public values. Do not expose the entire presentation/server bundle or allow arbitrary expressions. Unsupported/missing values must have a chosen hide/placeholder behavior; previews show missing values before publication. Relative times must grow stale naturally and must never become a false fresh check. Expected interval is descriptive and must not change the external checker schedule.

## Navigation, user menu, new pages and styling

Navigation controls: add/remove/reorder links, label/icon, group, audience, internal route or HTTPS destination, desktop/mobile visibility, compact/full labels, sticky header, alignment, width, height preset and mobile overflow/menu mode. Use the same resolved items in header, mobile navigation and command search. Keep placement choices separate so the footer need not mirror the header.

Account-menu controls: row order/groups/dividers, labels/icons, allowed destinations, profile banner/avatar/tag visibility, menu density and trigger presentation. Implement route links and fixed actions as distinct types. Logout remains a real logout action; administrative visibility still depends on server-side authorization. Keep a reliable recovery route for the administrator if a menu configuration hides normal editor access.

New pages: add structured informational pages with unique slug, title, audience, navigation placement and registered modules. Reserve existing app/API/auth/admin/legal paths. Use a bounded custom-page route; never let a page definition replace an existing operational route. A page link's audience setting does not grant access to private APIs. Protected custom content must be served from an authenticated projection, not hidden with CSS or shipped in a public snapshot.

Appearance: retain the documented neutral Zinc palette and semantic states. Add sitewide typography scale presets, density, radius, surfaces/borders, maximum width, section rhythm, navigation presets and approved per-module variations. Use shared CSS variables/variants with bounded choices. Site defaults and a member's view preferences are separate, with defined precedence and a reset action. No arbitrary CSS, JS or HTML editor is needed for the requested control.

The full Everfall Limited Watcher title and footer-only legal links remain required. "Full control" means control over supported content and presentation within those existing product rules. Expanding beyond those rules would be a separate explicit decision.

## Protected publication design

Separate editing storage from public delivery. D1 holds drafts and editorial records; a validated, public-only published artifact in R2 serves website content independently of D1. Keep announcement/widget operational settings under their existing owners; extract only what a public preview actually requires. The website endpoint must not read D1 merely to discover the published revision.

Suggested artifact contract: schema version, monotonically increasing revision, published time, content hash, minimum renderer version, page definitions, public navigation/appearance, state copy, and public asset references. Keep editor identity, drafts, sessions, private server settings and private prices out. Store immutable revisions plus a current publication pointer. Use the R2 binding rather than a publicly cached bucket URL for the publication read path.

Publication steps:

1. Save/validate a durable draft with its base revision. Reject stale same-page edits with a clear reload/compare path rather than silently overwriting them.
2. Compile the entire public website artifact, validate schema, destinations, audience projection, assets and renderer compatibility. Preview this compiled artifact using the public composition.
3. Write an immutable revision and verify it can be read. Persist a pending publication record before activation.
4. Activate the pointer with a conditional write against the expected prior pointer. An older/slower publisher must not supersede a newer revision.
5. Record completion and serve the revision from the public endpoint. Return success only with a confirmed active revision; if the result is uncertain, show a reconcilable pending status and re-read it. Make retries idempotent with a publication ID. Handle activation success followed by D1 bookkeeping failure explicitly.

D1 and R2 do not form one atomic transaction. Pending records, immutable objects, conditional pointer activation and reconciliation are required; do not describe a best-effort background mirror as guaranteed publishing. Ordinary page saves must never advance a published pointer. Rollback publishes a selected historical artifact as a new active revision and must not revert operational settings.

Read behavior:

- Read the current published artifact through a bounded public resolver, with short-lived cached revision discovery and immutable revision caching. Define a measurable normal update-propagation target; all browsers cannot be promised instantaneous refresh.
- Seed the initial public page with the resolved artifact or block editorial rendering behind an approved loading shell until it arrives. Centralize query hydration so PublicLayout and page content use the same revision. Do not briefly render generic defaults before the request finishes.
- On D1 failure, public content continues from R2; live widgets independently use their existing safe stale/unavailable behavior.
- On transient artifact-fetch failure, retain the last validated published revision already loaded. Never replace a good loaded revision with an error response or partially defaulted object.
- Include a specifically owner-approved packaged fallback with the application deployment. Make its revision visible in the publishing dashboard; show when it trails the active revision. Refreshing that packaged asset requires a build/deployment, so it cannot silently be represented as updated by every editorial publish.
- If R2 and all caches are unavailable for a first-time visitor, the packaged approved revision is the bounded fallback. It may be older. If no approved compatible artifact exists, show an owner-approved unavailable shell rather than inventing page content.

No design can guarantee the latest publication or full live functionality through total provider/network failure. The concrete guarantee should be: D1 unavailability does not replace approved website content with factory defaults; broader failures serve an identified approved fallback or a controlled unavailable screen. Retaining approved content does not freeze live stock or status as healthy.

Use content hashes, schema validation and compatibility gates. Deleted sections and intentional blanks stay deleted/blank in every artifact. Avoid per-field merges with current factory defaults during outage reads; migrate and compile whole valid artifacts before activation. Retained revisions need an explicit lifecycle and invalidated/revoked content policy. If removal is privacy/security-critical, decide whether a fail-closed shell takes precedence over serving a potentially older snapshot.

Cloudflare grounding: the [Cache API](https://developers.cloudflare.com/workers/runtime-apis/cache/) is local to the originating data center, so it is an accelerator rather than the durable source. [R2 consistency and conditional writes](https://developers.cloudflare.com/r2/reference/consistency/) support this publication design. [KV propagation](https://developers.cloudflare.com/kv/concepts/how-kv-works/) makes an unversioned KV mirror unsuitable as proof that every visitor has the latest publication. [Static assets bindings](https://developers.cloudflare.com/workers/static-assets/binding/) support a packaged fallback but do not turn it into an automatically updated editorial copy. These are proposed uses, not implemented guarantees.

## Reporting and dashboards

Reuse SummaryGrid/SummaryMetric, Card, Table, Tabs, Select, Dialog and existing QueryState patterns. Add a chart primitive only if trends require it; no new chart dependency is needed for initial counters and tables.

| Dashboard | Useful information | Data rule |
| --- | --- | --- |
| Publishing | Active revision/time, saved draft, changes awaiting publication, last packaged fallback, rollback history, failed/pending publication | Read actual activation/validation records; distinguish draft saved from published |
| Content coverage | Pages/modules/fields with controls, missing owner controls, unused links, unsupported variables, preview warnings | Derive from a registry checked against actual renderers; counts alone do not prove complete coverage |
| Continuity | Serving source, active/fallback revision, snapshot age, dependency failures, repair needed | Distinguish content freshness from live monitoring freshness; dashboard itself must support a read-only continuity view if D1 fails |
| Monitoring | Attempts versus successful verification, late checks, blocked/unavailable periods, selected time range | Existing log window and known gaps must be shown; do not call every attempted check a success |
| Discord delivery | Sent/failed/skipped, queue backlog, retry age, configured server readiness and widgets | Reuse operational owners and preserve private audiences; no resend from a viewing action |
| Resource health | Content endpoint source/hit counts, fallback use, read errors and query-cost evidence | Provider quota metrics require an actual supported metrics source; missing data is unknown, not zero |

Long-term charts require durable aggregate records; existing bounded logs are not a complete historical warehouse. Prefer low-volume time buckets and known-window summaries to expensive repeated raw-log scans. Measure baseline D1 calls and polling before introducing more reporting. Do not add visitor tracking merely to populate charts; any new collection, retention, cookies or providers trigger the repository's same-change Privacy/Terms review.

## Execution plans

Each work package below inherits the baseline, evidence, reuse, acceptance and product boundaries above and can be reviewed independently. Reopen named owners before implementation, particularly where another session is actively modifying them.

### 1. Preserve approved published content — priority P0

Evidence chain: public presentation endpoint → getPresentationConfig → D1; page/useSiteContent defaults when data absent. Owner request requires continuity. Scope: website content delivery and publication, not stock/delivery algorithms.

Change: introduce a public artifact compiler/resolver (suggested `src/publicSitePublication.ts`), storage-backed immutable revisions/conditional activation, initial hydration, and an approved packaged asset. Update `src/api.ts`, presentation persistence integration, `src/web/lib/useSiteContent.ts`, page query owners and the Node ASSETS wrapper as needed. Do not put node imports into Worker modules. Keep R2 implementation behind a storage interface with an appropriate local implementation for AI Studio.

First migration must capture the actual saved configuration and current rendered additions, not just DEFAULT_SITE_PAGES_CONFIG. Produce a dry-run comparison of copy, visibility, order, CTA destinations, legal notices and assets before first activation. Preserve a recoverable export. Do not capture default/error responses as approved state.

Verify: cold browser plus expired edge cache plus D1 errors still shows approved custom content; loaded tabs never regress to defaults; R2 failure exercises documented fallback; corrupt/incompatible artifacts are rejected; concurrent/out-of-order publishes do not replace newer content. Include deletion/blank fields and actual custom legal text.

### 2. Complete the content inventory and module/state model — priority P0

Evidence chain: partial HomePageContentConfig controls, fixed HomePageSections status text, appended PublicExtraSections. Scope: registered pages/modules and shared public labels.

Change: add a typed section registry and page instance model near `src/shared/pageSections.ts`, state-copy definitions and website variable scopes. Extend `presentation.ts`, `siteContent.ts` and editor API types through their existing shared ownership rather than duplicating contracts. Migrate current built-ins and appended sections idempotently to one ordered list. Reuse HomePageSections, FeaturesPageSections, AboutPageSections, VehicleCard and PublicExtraSections rendering where compatible.

Produce a tracked content manifest with route, component, field ID, present control, audience, variable scope, blank/hidden policy and planned owner. Cover public pages, History/detail, Server Manager, Changelog, all admin routes, sign-in/access-denied/loading/empty/error states, modal content and SEO. Protected operational actions retain fixed action IDs even when labels change. Declare any intentionally fixed protocol/product text explicitly; no silent unowned fields.

Verify: every visible editorial field in the manifest is editable or explicitly identified; added modules can be inserted between built-ins; ordering survives reload; duplicated modules share data queries; preview fixtures exercise every real state. Use source/render integration checks to catch newly introduced hardcoded editorial text, not a brittle blanket ban on string literals.

### 3. Simplify the editor and complete preview parity — priority P1

Evidence chain: one large AdminPagesPage form, additional numbered copy fields, preview compositions excluding route injections. Scope: editing workflow and reusable page composition.

Change: decompose AdminPagesPage into page outline, module inspector, variable picker, state simulator and public composition preview. Use existing Tabs, Dialog, Input, Switch, Select, Button, IconPicker, ResponsivePreview and page presets. New shared editor components are justified by the new registered module contract; they belong under the admin feature, not an unrelated UI framework.

Move `PrivacyPage.tsx` and `TermsPage.tsx` signInNotice/deliveryNotice strings and associated headings into stable editable legal fields/clauses. Consolidate any duplicate disclosure deliberately, preserving meaningful coverage. Feed the same resolved whole-page model into preview and public routes, including header/footer, conditional notices and creator contact. Any test of preview parity must compare whole route composition, not only LegalPageSections with optional props absent.

Verify: edit/save/reload, long text, blank optional values, hidden fields, failing save/retry, keyboard reorder, desktop/tablet/mobile preview, all module states; preview does not contact Discord or run a store scan. User-facing help remains brief.

### 4. Add navigation, account menus and custom editorial pages — priority P1

Evidence chain: fixed links in PublicLayout/UserAccountMenu/AppSidebarNavigation and InterfaceTools consumers. Scope: public/member/admin navigation presentation, existing actions, new informational routes.

Change: shared typed link/action catalog plus placement configurations; owner navigation editor with route picker, audience, order and preview. Update header/mobile/footer/sidebar/account menu/search together. Add a reserved-route-safe custom editorial page route and page record model. Preserve server authorization and a reliable owner recovery path; hiding navigation never secures a page.

Verify: anonymous/member/admin combinations; current-page styling; mobile overflow with maximum link counts/long labels; internal/external URL validation; real logout; protected route/API denial when linked directly; private page bodies absent from public artifacts. Legal links remain in the footer.

### 5. Add bounded styling controls — priority P1

Evidence chain: existing pageLayoutPresets, public-shell classes, per-page surfaces and width/density preferences. Scope: published website appearance and optional per-module overrides.

Change: versioned appearance schema resolved through shared CSS variables and component variants; compact presets for layout, typography, surface, radius and nav presentation. Define precedence: site defaults → page/module overrides → explicitly allowed member view preference. Do not expose raw class names as the owner interface.

Verify: preview/public parity, long titles/links/menus, narrow mobile width, keyboard and contrast checks, reduced motion, no horizontal overflow, neutral actions and semantic status colors. Keep changes to existing tokens coordinated rather than scattering literal values.

### 6. Durable drafts, publication history and recovery UI — priority P1

Evidence chain: AdminPagesPage currently autosaves non-legal edits directly; per-page JSON patching protects other pages but has no same-page expected-revision comparison. Scope: owner editorial workflow.

Change: durable draft records with base revision, saved/active status, full-site change review, server-side conflict detection, publication history/diff, export/import and rollback UI backed by package 1. Legal changes keep explicit review. Reset-to-default is an intentional draft edit, never an outage fallback. Bulk imports must be schema-versioned and preserve incompatible content for review rather than drop it silently.

Verify: two tabs editing the same page; unrelated pages saving concurrently; changes made during an in-flight save; browser restart; partial storage failure; repeated publish; rollback; deployment with old/new renderer versions; no publishing of unsaved drafts. Expected interval edits retain their existing operational behavior and must be separated visibly from pure display edits.

### 7. Add editorial and operational overviews — priority P2

Evidence chain: existing overview counters/logs and monitor summaries; missing editorial/continuity reporting. Scope: owner reporting and configurable dashboard presentation.

Change: publishing/coverage/continuity cards first, then efficient known-window monitoring/delivery aggregates. Add date filters, drill-down tables and export where useful. Administrator can choose metric order, visibility and density; cannot edit measured values. Keep manual operational actions distinct and confirmed through their existing workflows.

Verify: unavailable metrics show unknown, source/time window/gaps are visible, stale values are marked, dashboard refreshes do not amplify D1 queries, private aggregates stay private, and monitoring/report pages do not trigger broadcasts.

## Validation and release gates

Before each implementation package, recheck upstream and preserve unrelated work. Use the repository's existing test runner for meaningful behavior tests. Add targeted cases for storage/publication failures, concurrency, migrations, private projection and render parity; do not create tests that only repeat literal schema declarations.

Run `npm run lint`, `npm test`, the pinned-version `bun run build`, and `npm run check:worker` for the application changes. For dependency changes, also follow AGENTS.md's complete manifest/lockfile workflow: pinned Bun install, `npm install --package-lock-only`, `npm run check:lockfiles`, `npm ci`, and both CI verification jobs. Do not install a layout/chart/editor dependency before confirming that existing primitives are insufficient.

Record engineering changes in CHANGELOG.md and unique member-facing releases inside the website markers; run `npm run changelog:generate`. Include the generated catalog with its source. Planning alone does not create a member release or modify that catalog.

Review/update Privacy and Terms in the same implementation change whenever new editorial audit records, retention, analytics, storage/services, user data or deletion behavior alter published practices. Do not invent legal guarantees or silently edit owner-published clauses during a deployment.

Final acceptance requires: cold anonymous outage rehearsal; signed-in member/admin checks; matching full previews; repeatable migration/export/rollback; same-page conflict protection; independent live status freshness; no editorial writes sending Discord messages; preserved historical listings and server settings; Node and Worker compatibility. Verify GitHub checks and any connected Cloudflare build separately if implementation is later pushed.

## Delivery order and completion definition

Deliver 1 → 2 → 3, then 4/5/6 in reviewable increments, then 7. Durable draft and publishing UI should follow the initial publication service early enough that expanded forms do not continue publishing every keystroke. Each increment must preserve an exportable working website configuration.

The work is complete when the owner can edit every registered editorial surface, place supported modules where desired, control navigation/account presentation and approved styling, preview every relevant state, publish or roll back a complete revision, and verify which approved revision is being served during a D1 outage. Monitoring and Discord behavior continue under their existing controls.

Unresolved facts to verify during implementation, not reasons to block this plan: actual production overrides; live quota/error evidence; suitable revision/aggregate retention; existing private-content audiences; artifact size and asset lifecycle; update propagation target; renderer compatibility strategy; owner-approved emergency shell; whether a fallback may retain a superseded legal/privacy-sensitive paragraph. The first migration and publication review should make these concrete before activation.
