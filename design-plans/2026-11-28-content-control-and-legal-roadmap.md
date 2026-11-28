# Everfall Limited Watcher: content control and legal overhaul

Prepared 2026-11-28 against `6ae71ac`. Status: planning only; no application or published policy changes. This expands the server-manager roadmap to cover every route, shared shell, and editorial surface. Prioritize this work before broad visual refinement.

## Outcome

Give the owner control over published copy and remove unnecessary explanation throughout the website. Privacy Policy and Terms of Service should be coherent, professional documents covering the website, Discord bot, integrations, and actual data practices. Move operational tutorials and implementation details into contextual help or documentation unless needed for a meaningful disclosure.

Liability reduction means accurate commitments, clear service boundaries, appropriate contract terms, and working operational processes. It is not a promise that a disclaimer eliminates liability. Final governing-law, liability, indemnity, and dispute provisions require jurisdiction-specific legal review; do not invent an operator entity or jurisdiction from a computer timezone.

## Source-confirmed problems

1. `PrivacyPage.tsx` and `TermsPage.tsx` render `LegalPageSections`, then append hardcoded presence, profile, recovery/test-preview, workspace-preference, and automation content. Those appended sections are outside the page editor's content model.
2. `LegalPageSections.tsx` replaces required section bodies/headings with canonical defaults. `normalizeTextSectionsList` in `src/shared/presentation.ts` independently performs the same replacement. `AdminPagesPage.tsx` disables those heading/body inputs. Unlocking only the editor would not fix persistence or rendering.
3. The editor's legal preview renders `LegalPageSections` and `AutomationNotice`, omitting other appended sections shown on the routes. Current preview is not the full published document.
4. `sanitizePlainPageText` treats empty text as a request for fallback text. Optional copy can therefore reappear after an attempted removal. Legal section bodies are capped at 2,400 characters and normalization slices content; the editor allows 12 sections while legal normalization allows 14.
5. `PublicLayout.tsx` has hardcoded footer copy. `AboutPage.tsx` appends a creator contact card after the configured page renderer. These are examples of the same ownership gap outside legal pages; a complete route inventory remains to be done.
6. Default privacy wording describes the received guild list as servers with management permissions, while Discord's `guilds` scope allows basic information about all user guilds. Trace the callback's received payload and subsequent filtering before final wording.
7. Default privacy wording implies removal via dashboard/bot removal and broadly describes automatic expiration. A complete account/server data deletion workflow, physical cleanup timing, backups, and production provider retention were not established by this review. Do not publish these as verified deletion guarantees.

## Plan 1 — Inventory every content owner

Priority: P0. Dependency: none.

Produce a route-by-route register of visible headings, body text, captions, CTA labels, notices, empty/error states, SEO descriptions, shared footer/header text, and injected components. Include Home, Features, About, History/detail, Server Manager, Changelog, both legal routes, authentication/route states, and every registered admin route. Start from `src/web/router.tsx` and trace each rendered composition; searches alone do not establish that text ships.

For each item record its route, source owner, current text, editor location, intended audience, and action: keep, shorten, move to help, consolidate, or remove. Include all existing editor overrides and extra sections; do not assume source defaults equal live content. Treat this as a content audit, not a generic search-and-replace.

Done when: every text-bearing surface has an owner and every editorial item has a control or a named implementation task. Record unverified production content explicitly.

## Plan 2 — A complete content model and owner controls

Priority: P0. Dependency: 1.

Extend the existing `SitePagesConfig` and Pages editor rather than creating a parallel CMS. Add controls for currently injected sections and shared site copy. Organize the editor into page content, shared site content, and application labels/help so settings remain findable. Offer content editing, section ordering, visibility, CTA labels, and approved destinations where applicable. Preserve fixed section IDs independently of editable headings.

Define missing, empty, and hidden as separate values: missing uses a documented default; deliberately blank optional text stays blank; hidden sections stay hidden. Align limits in UI, API validation, storage, and rendering. Reject over-limit legal content with an actionable message instead of silently truncating it. Keep plain-text rendering initially; no arbitrary HTML or executable content is required.

All narrative copy should be owner-editable. Operational values, authorization, role/channel IDs, permission rules, and status meaning remain server-controlled. For essential labels/notices, expose editable wording with validation; make any fixed protocol strings explicit in the editor inventory. Add allowlisted routes/HTTPS URL validation for configurable links.

Targets: `src/shared/presentation.ts`, `src/shared/pageSections.ts`, `src/web/lib/api.ts`, `AdminPagesPage.tsx`, `PageExtensionsEditor.tsx`, relevant renderers and shell owners, presentation save/read paths in `src/api.ts` and `src/kv.ts`.

Done when: an owner can edit or remove an optional paragraph, save, reload, and see exactly the same result publicly; clearing text never resurrects unwanted defaults. Existing administrator authorization remains enforced server-side.

## Plan 3 — One legal document renderer and editable clauses

Priority: P0. Dependency: 2.

Move all current appended legal disclosures into the legal document model, then consolidate them editorially in plans 5–6. Remove narrative JSX appendages once migrated. Use the same full document composition in the Pages preview and public routes, including headings, effective date, operator/contact details, all clauses, and related-document links.

Replace hardcoded required prose with required coverage metadata. Owners must be able to edit the wording of every clause. Required subject matter can be checked before publication; no normalizer or renderer should silently restore an old paragraph. If an owner removes/replaces a required topic, identify the missing topic and allow a replacement clause to satisfy it. Structural checks do not certify legal adequacy.

Migrate saved overrides idempotently with stable IDs, preserving current owner text, ordering, and optional sections. Capture both edited model content and currently appended disclosures before migration. Do not infer that an obsolete default is the owner's preferred wording.

Done when: every visible legal paragraph has an editable field; save/read/render preserves edited formerly locked clauses; preview and public documents match without duplicate sections.

## Plan 4 — Verify scopes, data, retention, and deletion

Priority: P0. Dependency: none; can run alongside 1–3.

Build a processing matrix: feature, authorization source, received data, retained subset, purpose, public/private audience, recipient/provider, storage, retention trigger, physical cleanup, deletion path, and applicable legal topic. Cover sign-in, guild access, profiles/creator card, channels/roles, bot permissions, messages and sticky positioning, widgets/events, store history/media, logs/errors, previews, webhook publishing, presence/Gateway state, session cookies, caches, and appearance preferences.

Current source anchors: `src/admin.ts` requests `identify guilds` and sets the main session cookie to 86,400 seconds. Bot invite URLs request `bot` and `applications.commands`; these must be distinguished from user sign-in scopes, bot permission bits, and Gateway intents. `src/kv.ts` has a seven-day monitor-log retention constant and a separate delivery-log cap of 100 records. These facts do not establish a universal log lifetime or actual production cleanup timing.

Trace the actual OAuth callback, token handling, database schema/migrations, expiry reads/deletes, logout, installation removal, and provider settings. In particular, distinguish access expiry from physical deletion and bot removal from record deletion. Resolve contradictions between sticky recent-message inspection and any claim that no unrelated chat metadata is read. Do not promise no IP collection or no provider logging without verifying hosting/CDN behavior.

Done when: every proposed policy claim has source/configuration evidence or an explicitly unresolved operational decision. If promised deletion is missing, create a separate implementation task; truthful wording does not substitute for Discord's deletion requirements.

## Plan 5 — Rewrite Privacy Policy as a professional document

Priority: P0. Dependency: 4 and operator details.

Draft a complete policy covering:

- Operator identity, contact, effective date, and covered services.
- Data categories and sources: visitors, signed-in users, server managers, public creator profile, and Discord/server interactions.
- OAuth scopes and bot access, explained by purpose and actual received/retained data.
- Purposes and, where applicable, lawful bases; required versus optional data.
- Cookies/session handling, browser preferences, and any verified analytics or tracking.
- Service providers, external image/network requests, sharing, public Discord outputs, and applicable international transfer disclosures.
- Category-specific retention, expiration/cleanup distinctions, backups and justified exceptions where verified.
- Practical access/correction/deletion requests, authentication of requests, authorization revocation, and bot removal; explain their different effects.
- Security described without absolute guarantees; age eligibility/children, applicable regional rights and complaints, and policy updates.

Fold presence, automation, test previews, and profile details into the appropriate data/purpose/retention sections. Avoid database-table walkthroughs and feature tutorials. Keep provider identification and material collection/sharing disclosures where relevant; shortening must not conceal actual processing. Assess regional applicability rather than asserting compliance everywhere or selecting a generic age threshold.

Done when: the document covers the complete matrix without repetition, unverifiable statements, fabricated contact details, or hidden hardcoded additions. Confirm the contact channel is monitored before publication.

## Plan 6 — Rewrite Terms around responsibilities and service risks

Priority: P0. Dependency: 4 and operator/jurisdiction decisions.

Prepare clauses for service scope and operator identity; eligibility and assent; authorized server administration; user-configured destinations, role mentions and automations; acceptable use and security; third-party storefront/Discord dependency; independence and non-affiliation; intellectual property/media rights and an appropriate complaint route; service changes/suspension/termination; privacy linkage; warranties; liability; disputes; and updates/contact.

Address concrete risks: delayed/missed/duplicate notifications, stale or incorrect stock/pricing, no reservation or purchase guarantee, third-party checkout rules, and interruption or permission changes. Define what the service actually supplies. Verify whether any charges exist before drafting payment/refund clauses. Do not imply archiving third-party media establishes ownership or permission.

Have jurisdiction-specific review select an appropriate liability cap, excluded loss categories, warranty language, mandatory-rights carve-outs, and governing law. Evaluate narrowly scoped indemnity and dispute terms only where justified. Do not copy Discord's arbitration clause into this service, invent an arbitrary cap, or claim all liability is waived. Any assent mechanism must be reviewed as an interaction and recordkeeping requirement, not assumed from a footer link.

Done when: Terms allocate the actual responsibilities and risks without blanket immunity claims, unsupported guarantees, infrastructure tutorials, or conflicts with the Privacy Policy.

## Plan 7 — Remove filler across every page

Priority: P1. Dependency: 1; apply through 2.

Give each route one primary job. Keep Home concise with a clear value statement and next action. Consolidate overlapping feature/architecture explanations on Features/About. Keep History focused on listings, filters, and relevant timestamps; keep Dashboard focused on setup, status, and actions. Reduce repeated admin instructions to short field help. Preserve existing notices necessary to avoid harmful or surprising actions.

Move explanations that help only some users into contextual Help/Details disclosures. Replace internal terminology with plain language where it does not identify a needed provider or operational fact. Avoid repeating a disclaimer in multiple cards; choose a clear appropriate home and retain legally necessary notices in context. Keep release content controlled by its existing changelog/editor workflow, not a second page-copy catalog.

Produce before/after copy alongside the inventory so removals are reviewable. Use no arbitrary word-count quota that would cut necessary disclosures.

Done when: each retained paragraph serves the page's task, a material disclosure, or an actionable recovery step. All editorial changes are visible in the owner's controls.

## Plan 8 — Publication, revisions, and rollback

Priority: P1. Dependency: 2–3.

Make editing versus publishing explicit. First inspect existing persistence before adding version history; draft state in a browser alone is not a durable unpublished draft. Plan a stored draft, published revision, version/effective date, full preview, diff, and rollback with optimistic concurrency protection against overwriting another editor session. Preview and save must not send Discord messages.

For legal revisions, keep the previously published document available until a complete replacement is published. Validate both documents against their shared operator/contact data and processing matrix. Allow coordinated publication when a change affects both policies. Rollback should create a traceable revision rather than erase publication history. Retain only necessary editor/revision metadata; new history/acceptance records require a defined retention period and same-change policy review.

If assent records are legally required for the selected terms, specify which version and action are recorded, when renewed assent is appropriate, and how records are retained before implementation. Do not add blanket consent to data processing or tracking as a shortcut.

Done when: incomplete drafts cannot replace the live legal document; concurrent editing is detected; a complete revision can be previewed, published, and rolled back without deployment or data loss.

## Plan 9 — Keep future code and policies aligned

Priority: P1. Dependency: 3–6.

Retain AGENTS.md Issue #18's same-change legal review rule. Add a short change checklist linking any scope/data/cookie/retention/provider/deletion change to the processing matrix and affected editable legal clauses. Future disclosures belong in the managed document model, never appended JSX. Required-topic validation checks presence/structure only; it cannot judge whether wording matches the service.

Add focused checks for the actual regressions: edited required clauses survive normalization; intentional blank fields stay blank; section limits agree; oversized legal text is rejected; migrations preserve overrides; preview includes every published clause; and editorial permissions are enforced. Use existing test owners under `src/shared/__tests__/`, including the existing presentation/engine tests, rather than duplicating the test framework.

Done when: a developer can update a behavior and its policies without introducing another uneditable paragraph, and regression coverage detects the original failure modes.

## Plan 10 — Review and delivery gates

Priority: P1. Dependency: all relevant slices.

Verify every route from the inventory, including shared shell text and signed-in/anonymous states. Test long legal documents, mobile reading, headings/anchors, keyboard editing, unsaved edits, API errors, publish conflicts, and rollback. Verify actual persisted overrides as well as source defaults. No live Discord sends are needed for copy validation.

For implementation slices run `npm run lint`, `npm test`, `bun run build`, and `npm run check:worker`, plus focused content migration and publication checks. Follow lockfile requirements if dependencies change. Update engineering and member-facing changelogs and regenerate release notes. No production deployment, Cloudflare variable edits, or published policy replacement is authorized by this planning document.

Done when: the owner can control all editorial copy, both legal documents match verified operations and reviewed legal decisions, and the published pages exactly match their preview.

## Owner-selected identity and contact preferences

The owner selected their GitHub display name, GitHub privacy-protected email, and United States as the publicly stated location. A live GitHub profile lookup on 2026-11-28 returned display name **Chase** for `itschase` at `https://github.com/itschase`. Use **Chase** as the operator name; do not invent a company or publish a personal name/address beyond this selection. Use **United States** for the public country, without assuming a state or selecting governing law from the machine timezone.

Interpret “GitHub private email” as GitHub's privacy-protected `noreply` email, not the private inbox associated with the GitHub account. A current authenticated GitHub lookup returned account ID `21324442`, username `itschase` and display name `Chase`. The new defaults use the privacy-protected address `21324442+itschase@users.noreply.github.com`; the older repository Git email is not used as the public policy contact. Do not discover or expose the account's underlying personal email.

Do not label a noreply address as a monitored privacy-request inbox or generate a misleading mailto-based request process. Plan a working GitHub-based contact method, subject to confirming what the owner actually monitors and what supports private requests. Public GitHub issues must not ask users to post personal data or identity evidence. A GitHub profile link alone does not establish an operational deletion-request process. Keep this contact capability as an explicit prerequisite rather than substituting an unapproved public email.

## Decisions required before legal publication

- Operator display name and country are selected above. Confirm the intended GitHub privacy-protected address and a functioning private legal/privacy-request channel consistent with that preference; current configured policy contact defaults are not proof of a monitored inbox.
- Applicable regional obligations, age eligibility, warranty/liability/dispute language, and an appropriate assent approach.
- Verified retention/deletion process, provider configuration, backup handling, and any gaps requiring implementation.

These decisions do not block the content inventory or editor architecture work.

## Delivery order

1. Audit ownership and data practices: plans 1 and 4.
2. Repair editability, migration, and preview parity: plans 2 and 3.
3. Draft/review the complete legal documents and reduce page copy: plans 5–7.
4. Complete publication controls, regression coverage, and verification: plans 8–10.

Use the earlier server-manager roadmap for dashboard-specific behavior. Consolidate its draft protection and preview tasks with this roadmap rather than implementing two competing systems.

## Research used in planning

- [Discord OAuth2 documentation](https://docs.discord.com/developers/topics/oauth2): distinguish user scopes, installation scopes, and their authorized data.
- [Discord Developer Terms, section 5](https://support-dev.discord.com/hc/en-us/articles/8562894815383-Discord-Developer-Terms-of-Service): accurate privacy disclosures and API-data deletion obligations.
- [Discord Developer Policy](https://support-dev.discord.com/hc/en-us/articles/8563934450327-Discord-Developer-Policy): permitted API-data use and handling responsibilities.
- [ICO right-to-be-informed guidance](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/individual-rights/individual-rights/right-to-be-informed/): disclosure coverage when UK GDPR applies; applicability has not been determined.
- [New York Court of Appeals, Matter of Part 60 Put-Back Litigation](https://www.nycourts.gov/reporter/3dseries/2020/2020_07687.htm): an example of jurisdiction-specific limits on liability clauses, not a determination that New York law governs this service.


## Implementation progress — 2026-11-28

Completed in the current change: shared legal renderer and preview parity; editable formerly locked clauses; exact-default migration and preservation of customized legacy clauses with current-feature disclosures; professional replacement defaults; deliberate legal review/publication; server-side document validation; shared footer/member-page introduction/creator visibility controls; editable static Features paragraphs/headings; shorter default public copy; blank-copy preservation; and removal of duplicate content-only status requests.

Validated with focused storage/API/rendering tests and local fixture browser checks. The fixture browser confirmed zero writes while legal text was edited and a save only after explicit publication. These fixtures do not validate production session behavior, a working private GitHub contact channel, or legal enforceability.

Still planned: exhaustive all-route/admin microcopy inventory, durable server-side unpublished drafts, revision history/rollback, same-page concurrent-editor conflict handling, a verified private request channel, jurisdiction-specific legal review, and operational deletion-process verification. Existing per-page atomic saves preserve unrelated pages; this is not a claim that same-page conflicts or revision history are implemented. The legal policy does not introduce a monetary cap, indemnity or forced arbitration without a jurisdiction decision.

D1 review is tracked separately in `2026-11-28-d1-efficiency-review.md`; production measurements and larger SQL/cache optimizations remain planned.
