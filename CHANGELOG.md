# Changelog

## 2026-12-11 - Manual personal Discord activity checks

- Add a Settings toggle and an immediate check of verified stock and Discord activity acceptance without restarting the bot relay.

## 2026-12-11 - Restore Windows updater HTTPS compatibility

- Keep modern system HTTPS defaults or require TLS 1.2 for GitHub release discovery and verified asset downloads in legacy Windows builds.

## 2026-12-11 - Personal drop activity on Windows

- Derive an opt-in personal Discord activity from verified available IDs; leave the account custom status and bot activity unchanged. Coalesce tray history writes, restart the tray after three hours, and automatically apply verified updates at launch.

## 2026-12-11 - Recognize the current vehicle package layout

- Read the active package panel by its own purchase link rather than the featured sidebar; test the layout against both current drops and render verified livery counts separately.

## 2026-12-10 - Restore full listing metadata from store package pages

- Read store description bodies and explicit package prices, retain meaningful archived text when a later scan contains only a placeholder, and derive automatic badges from the displayed full description without replacing manual badge edits.

## 2026-12-08 - Pair the Windows presence app with a separate key

- Publish reproducible Windows tray source with encrypted, verified setup and independent website-key rotation. Leave the old signer available until the operator completes migration, and keep release alerts independent.

## 2026-12-07 - Use one renderer for website and Discord activity

- Publish only the rendered Discord profile payload from verified store data and saved dashboard settings. Keep the paused Gateway, release dispatch, and alert settings unchanged.

## 2026-12-06 - Protect release alerts from persistent profile activity

- Pause the optional persistent Discord profile connection to preserve shared runtime for release delivery. Preserve saved profile settings and keep the independent webhook card available.
- Preserve Discord v10 JSON resume parameters, avoid rotating healthy connections and duplicated status writes, and retry if activity settings are temporarily unavailable.

## 2026-12-04 - Accept HTTPS short links for the homepage community button

- Remove the hostname allowlist for explicit community destinations. The bot installation remains independent.

## 2026-12-04 - Give the homepage community invite its own editor field

- Add a draftable community invite override independent of bot installation. Keep existing invite links and use the generated invite when the override is blank.

## 2026-12-04 - Separate homepage Discord destinations

- Use the bot installation link for the hero and the Platform Server invite for the community section. Ignore legacy homepage overrides without rewriting saved pages.

## 2026-12-04 - Complete Discord login in a regular browser tab

- Commit the secure first-party session before the direct callback redirects; preserve the embedded handoff. Update both legal notices for the cookie modes.

## 2026-12-03 — Platform Discord server and guild installation permissions

- Add a platform-only destination for the public Discord invite and promotional embed. Keep publishing separate from saving the draft and restrict message writes to the configured guild and channel.
- Expose the community invite through an editable homepage section and use the same guild installation permissions for website and Discord install buttons.
- Complete the public-server settings panel and API, validate channel ownership and embed limits before Discord writes, and expose only the invite in public presentation data. Cover administrator access, draft saves without messages, scoped message updates, invalid links, and cross-server rejection.

## 2026-12-03 - Match widget styling after the final sellout

- Switch the configured dynamic accent and use recent verified artwork when the last active vehicle sells out. Preserve unrelated custom accents and listing details.

## 2026-12-03 - Recover in-stock Discord announcements during archive outages

- Recover exact matching bot-owned listing posts from configured channels while they are still in stock. Retain their message references for future verified stock changes.

## 2026-12-03 - Keep Discord widgets current during archive outages

- Refresh backed-up and identifiable legacy widgets without starving them behind listing edits. Repair existing stock rows and verification clocks while retaining manual details. Prefer verified in-stock artwork across widget rendering paths.

## 2026-12-03 - Apply configured Discord stock styling without D1

- Use the saved or published Discord template for the stock dot and accent, and update a visible verification clock using the confirmed stock observation. Repair previous text-only sellout edits in place.

## 2026-12-03 - Preserve published Discord details during stock changes

- Update the stock label and listing link without re-normalizing published quantity or cosmetic copy. Recover missing targets only from exact matches in the configured channel or the previous widget registry.

## 2026-12-03 - Preserve confirmed sellouts during archive outages

- Keep verified sold-out listings and galleries in the public queue and update tracked Discord messages and widgets from the same state without new notifications.

## 2026-12-03 - Keep full verified galleries during archive outages

- Preserve up to ten verified listing images in the live fallback and recover full galleries from scans already in the queue.
- Keep a backup of the Discord message targets and rendering settings after a healthy check. Use verified scans and confirmed delivery receipts to update existing messages without waiting for history to commit. Suppress all mentions, retry unconfirmed edits, and invalidate removed widget targets.

## 2026-12-03 - Keep verified live listings visible during archive outages

- Serve verified current stock from the existing release queue when the archive database hits its quota. Keep saved history separate, omit prices, and show only saved archive records when verification is stale or blocked.
- Recover scans already queued at rollout without resending Discord alerts. Refresh the homepage during fallback and keep direct links working for current listings.

## 2026-12-03 - Separate notification role source from member toggles

- Add an explicit existing-role versus managed EF Limited source choice in operator and Admin server controls. Infer older configurations as managed when roleless or using only their recorded managed role, and as existing when custom mention roles are selected.
- Keep ordinary mention selection independent of assignment capability: existing roles may be read and used for announcements even above the bot, while member toggles and confirmed styling continue to require their respective Discord permissions and role eligibility. No hierarchy or permission bypass is introduced.
- Saving the existing source with member toggles disabled performs no role mutation. Managed setup does not create a new role while custom mention roles remain selected; the operator must first clear or change that selection. The original one-time rollout is not repeated.
- Add dated, editable Privacy and Terms disclosures for the source setting and the distinction between ordinary mentions and assignment. Older published policies receive the supplemental fallback without replacing authored clauses. The source choice uses existing server configuration and adds no sign-in scopes, cookies or data categories.

## 2026-12-03 - Notification role ordering and install permissions

- Compare roles with equal numeric positions using Discord's role-ID ordering, including selecting the bot's highest role. Recover a previously created eligible role without creating a duplicate.
- Guard Manage Roles on future invitation links while keeping Administrator unrequested and leaving existing server permissions unchanged. Explain the installation behavior beside notification-role settings.

## 2026-12-02 - Personal Discord listing notification roles

- Compare tied Discord role positions using snowflake ordering when choosing the bot's highest role and checking assignability. Recover an already-created EF Limited role below the bot at the same numeric position without creating a duplicate; continue rejecting roles that actually outrank the bot.
- Add a separate action row below listing announcements for members to toggle their own notification role membership. Defer privately and return an ephemeral confirmation without posting a channel message or mentioning roles.
- Add matching controls in operator settings and the creator's Admin server details. A one-time snapshot opts in existing servers with no configured mention roles; later servers remain off until enabled manually. Create a permission-free silver EF Limited role only when no mention role exists. Explicitly enabled existing mention roles are reused, checked below the bot's highest role, and never duplicated.
- Provide a separate confirmed override that previews existing role names and colors before applying the EF Limited name and silver color. Recheck role hierarchy on submission and preserve role permissions and members.
- Coordinate role creation, settings changes and member interactions per server, retain bounded interaction receipts, and recover interrupted role creation without blindly creating duplicates. Validate Manage Roles, assignability, role hierarchy and permission-free self-service targets. Disabling preserves Discord roles and membership while hiding the button; changing mention selections disables self-service until explicitly enabled again.
- Patch only the button row on tracked announcements so settings changes preserve listing content, galleries and recorded check times. Keep test notifications free of notification toggles and mentions, and carry enabled destinations through queued release delivery.
- Retain configured role mentions visibly when listing announcements refresh, and repair missing role-only mention headers on tracked announcements, including existing custom-role servers during rollout. Suppress mention parsing and allowed roles on edits so restoring the visible mention never repeats its notification ping.
- Update both legal routes and editable policy notices for membership processing, role setup/recovery records, the fixed rollout cohort, bounded interaction receipts, private confirmations, manual styling and disable behavior. Existing authored clauses remain intact; the new notice supplies a dated fallback for previously published policies.

## 2026-12-02 - Keep widget check timestamps current

- Resolve the widget's last_verified variable from the latest successful store check before falling back to cached listing metadata, keeping it separate from Widget Last Updated.
- Include recorded monitor timing in widget content hashes and remove the unchanged-catalog shortcut. New verified checks refresh existing widgets even when stock is unchanged; repeating the same check still skips redundant edits. Increment the widget render version for existing deployments.
- Reviewed Privacy and Terms: existing operational timestamps and delivery records are used with unchanged data categories, retention, OAuth, cookies, services, and deletion behavior.

## 2026-12-02 - Refresh in-stock announcement check times

- Refresh tracked in-stock Discord announcements in place after each authoritative store scan, including queued, scheduled, and manual checks. Suppress mentions and keep failed checks, untracked messages, and sold-out history unchanged.
- Render the successful scan time even when unchanged listing records use the existing six-hour write throttle. Skip older scan replays and messages already updated for that check; failed edits remain eligible for the next verified check.
- Reviewed both legal routes: this uses existing listing timestamps, message tracking, and delivery logs without changing data categories, OAuth scopes, cookies, retention, services, or deletion behavior.

## 2026-12-02 - Save Discord templates separately from Pages

- Send only Discord template fields from Embed Manager so Pages drafts and publishing rules do not block template saves.

## 2026-12-01 - Match online status indicators

- Reuse the pulsing online indicator for the Store Monitoring and Bot Online states while keeping unavailable and pending states unchanged.

## 2026-12-01 - Separate schedule and monitoring details

- Center the contents of both monitoring cards. When shown together, keep the cadence and last check on the schedule card, put its timestamp on a separate line, and preserve status and outage details on the monitoring card.

## 2026-12-01 - Compose the homepage hero and monitoring cards

- Lay out monitoring cards as an equally sized pair on mobile and reserve the longest configured hero message’s height at each viewport width. Add validated hero gradient, accent, headline weight and background motion controls to the existing draft and publishing workflow.

## 2026-12-01 - Simplify admin publishing layout

- Keep website publishing controls on Pages, add a gap before the editor tabs, and remove the redundant card and its request from Overview.

## 2026-12-01 — Protected website publishing and expanded owner controls

- Separate private website drafts from the active publication. Store verified revisions independently of D1, activate them with conditional writes, reject competing editor saves, expose revision history and rollback, and retain the last loaded publication on older fallback responses.
- Capture the existing public presentation as an identified packaged fallback. Cold presentation reads prefer the saved publication and never turn a D1 exception into approval of factory defaults. Keep live stock and monitoring freshness separate.
- Add editable monitoring state copy, timing formats, module layout/visibility, insertable website values, module placement among built-in sections, and public informational pages. Configure public navigation, footer, account menu, sidebar/search and bounded appearance presets through existing components.
- Add full-shell draft previews, field-change review, draft export/import, publication/continuity summaries and pending operational synchronization recovery. Preserve existing announcement/widget template saves without publishing page drafts.
- Move route-injected legal notices into editable shared document content and disclose website revision/fallback storage. Keep sessions, private server configuration and member prices out of website artifacts; retain existing authorization and no-broadcast behavior.
- Cover private drafts, publication/rollback, CAS conflicts, corrupt snapshots, ambiguous writes, D1 outages, public projection, legacy template updates and cache regression with focused runtime tests. This delivery does not complete every operational/admin microcopy field or long-term statistical aggregates in the broader roadmap.

## 2026-12-01 — Straightforward server embed previews

- Removed the Server Manager preview annotations, selection highlights, and store-to-server diagram. Live widgets and vehicle announcements render directly through the existing Discord preview components using the selected server widget template, saved announcement formats, and catalog data.
- Kept the vehicle selector, in-stock/sold-out examples, and concise unavailable/empty states. Preview controls remain read-only. Updated rendered-preview regression coverage to reject the removed explanations while retaining published-template and gallery checks.

## 2026-12-01 — Discord activity layouts by monitoring phase

- Configure native Discord status, activity format, templates, and priority for monitoring and release delivery phases. Keep saved layouts and their clock settings available to the gateway during archive outages.
- Protect locked activity layouts on the server, require an explicit unlock to edit them, and reject stale concurrent settings saves.

## 2026-11-30 — Release delivery independent of the archive

- Persist authenticated external scans and send new release announcements through a SQLite-backed Durable Object. Seed known vehicle IDs and server destinations from the existing archive, then retain delivery receipts until they can be copied to D1.
- Update storefront health from the latest accepted scan and retry archive synchronization independently. Keep the last successful store check and separate pending-history status visible during an archive interruption.
- Retain the configured scrape schedule, server mention settings, and existing restrictions on test notifications.

## 2026-11-30 — Automatic store monitoring status

- Share monitor availability rules across Discord presence and the homepage, using the configured check interval and a 15-minute grace period for overdue checks.
- Preserve the last attempt and verification times in the existing presence gateway's independent storage. Keep the heartbeat retryable during an outage and wait for fresh verification before returning to Online.
- Default enabled Discord presence to automatic monitoring status and retain manual templates as an option in Bot Control.

## 2026-11-30 — Saved vehicle history during a database outage

- Serve a labeled copy of previously public sold-out records from the existing media bucket on archive read failures, with the two verified preserved vehicles as the initial fallback. Keep live stock and private price and delivery lookups separate.
- Preserve valid signed cookie sessions when optional database-backed profile and monitoring data are unavailable. The saved archive checks for recovery and normal History access resumes when the database returns.

## 2026-11-30 — Tracked sold-out repair and faster public archive loading

- Expose saved Discord delivery records on vehicle details through a private, per-listing endpoint with server authorization. Allow targeted sold-out edits and bounded automatic catch-up for recently failed edits, with no new announcement or role mention.
- Summarize retained monitor and delivery logs in Admin and flag incomplete listing details or gallery media that still relies on the storefront.
- Start the homepage catalog request before the route chunk loads. Serve a bounded catalog query and a compact heartbeat, keep the last loaded catalog on refresh errors, and use revisioned smaller covers while preserving the original galleries.
- Generate the small covers with the bundled WebP codec in both runtimes.
- Return an uncached service-unavailable response when the database account hits a daily quota so the homepage can offer Retry without showing an empty archive.
- Report storage failures during monitor ingestion as unavailable service instead of malformed JSON.
- Document the visibility of tracked delivery records and the use of smaller archived image copies in the built-in Privacy Policy and Terms, preserving owner-edited clauses.

## 2026-11-30 — Bound Node request bodies and static-file paths

- Cap Node-wrapper request bodies at 26 MiB, checking both declared length and accumulated stream bytes. Oversized bodies stop buffering and receive HTTP 413 with connection closure; aborted bodies reject rather than retaining a pending body-read promise. The limit preserves the image API's existing 25 MiB allowance.
- Replace the static-file string-prefix check with a relative-path directory-boundary check. On Windows, an absolute drive path embedded in a URL could previously resolve to an existing sibling such as `dist/client-private` and pass the `dist/client` prefix check. Regression coverage runs Windows and POSIX path semantics on either CI platform.
- Keep the implementation in a Node-only module; Worker modules and bindings are unchanged. Added bounded stream tests for exact-limit, declared/chunked overflow and premature-close cases. Both legal routes were reviewed: no scopes, data collection, cookies, retention, external services or deletion behavior changed, so no further policy update is required.

## 2026-11-30 — Sign-in isolation and test-notification authorization

- Restricted OAuth popup handoff delivery to the callback's own origin. The receiver now requires the active popup, the exact application origin, a handoff token and a supported local destination. Production and preview origins follow the same rule without a wildcard or forwarding-header allowlist.
- Shared browser-provenance validation across JSON APIs, OAuth handoff redemption and legacy configuration/test/pull forms. Reject sibling-site requests without origin proof, and stop treating forwarded host headers as an additional trusted browser origin. Cookie-authenticated maintenance triggers require same-origin POST; explicit maintenance-secret requests retain their existing contract.
- Block dashboard test notifications unless the saved guild environment is exactly `test`, before Discord permission checks, cooldown reservation or sending. Disable the production-server control with a visible explanation; preserve mention suppression and existing channel permission/cooldown checks.
- Added regression coverage for popup message forgery, callback target origin, cross-origin legacy/API mutations, cookie-authenticated GET maintenance triggers, and production-to-test transitions. Updated both legal routes with sign-in security disclosures while preserving editable owner-authored clauses, existing scopes, data categories, cookies, retention and deletion behavior.
- Source review and validation limits are recorded in `docs/validation/2026-11-30-focused-remediation.md`. Local tests/builds were not executed because the security-audit skill requires an OS-enforced execution sandbox unavailable on this host. No dependencies, Cloudflare settings, direct deployments, historical listings or live Discord messages were changed.

## 2026-11-29 — Editable expected check interval and Discord check clocks

- Added a validated 1–1,440 minute expected check interval in Pages → Shared content. Public timing APIs, page previews, Features/monitor labels, Discord help, and announcement/widget interval variables use the saved setting. Existing settings retain their fallback until edited. External schedules and storefront request cooldowns remain separately managed.
- Added Eastern Time (EST/EDT), fixed EST, UTC, 12/24-hour format, optional seconds, check-date/source/interval/next-clock variables, a Last Checked activity-name preset, clickable variable insertion, and previews based on recorded monitor data.
- Recorded store checks now request a private Durable Object presence refresh. The updater reads current D1 state and one newest listing rather than cached public endpoints/full catalog responses, distinguishes attempts from successful verification, coalesces concurrent refreshes, and spaces changed activities at least five seconds apart. Failed presence refreshes do not fail saved monitor results.
- Reviewed both managed legal routes and published policies: this change formats existing operational timestamps and status data without changing OAuth scopes, personal/server data categories, cookies, log retention, external services, or deletion behavior. No policy text or owner-authored clauses need replacement.
- Corrected the author and committer on the two preceding published commits to the owner's verified GitHub no-reply identity, using the explicitly approved history rewrite and an exact force-with-lease check. Runtime file contents were unchanged by that rewrite.

## 2026-11-29 — Cloudflare build status notifications

- Added an isolated queue consumer and event subscription for Everfall Limited Watcher build started, succeeded, failed, and canceled statuses. The existing EmoteDepot notifier and application configuration remain separate.
- Store the Discord destination in a notifier-only secret. Suppress mentions, restrict event sources and outbound destinations, retry transient failures, and omit raw build logs, author emails, credentials, and exception URLs from messages/logs.
- Added focused offline coverage for event isolation, status formatting, delivery/retry behavior, destination restrictions, and secret-safe error logging. Documented resource IDs, maintenance, queue retry limitations, privacy review, and the distinction between build events and direct deployments.
- Operator infrastructure only: no new member-facing website release or application data-policy change.

## 2026-11-29 — Release handoff and focused security review record

- Added `docs/validation/2026-11-29-release-handoff.md` to distinguish the shipped content/legal release, prior validation, deployment-time observations, remaining roadmap work, and unresolved OAuth messaging follow-up.
- Recorded the release/security-log timeline without assigning an unproven cause to the GitHub restriction. Confirmed older work branches contain patch-equivalent changes already integrated into the default `master` branch.
- Documentation only: no runtime changes, new member-facing release, production settings changes, or monitoring changes.

## 2026-11-28 — Editable legal documents and page copy

- Consolidated Privacy and Terms into the same managed renderer used by the Pages preview. Removed separately appended legal JSX, unlocked all legal text across editor/normalization/rendering, aligned section/body limits and rejected invalid/oversized publication before writes.
- Added professional default documents for Chase (United States), separate OAuth/installation/permission disclosures, category-specific retention descriptions, and qualified service/warranty/liability provisions. GitHub privacy-protected email is displayed without a misleading mailto action; the GitHub contact route warns against public personal-data requests. Exact previous defaults migrate; owner-authored clauses remain intact with current-feature disclosures preserved.
- Legal edits now require explicit review and publication instead of autosaving to the live page. Added shared footer/member-page introductions and creator visibility controls, plus editable previously hardcoded Features copy. Optional text can remain intentionally blank. Shortened exact built-in public/hero copy while preserving custom wording.
- Removed redundant public-status requests from Privacy, Terms and About; these routes reuse the shared presentation query. Added a source-grounded D1 efficiency plan covering query counts, full snapshots, guild batching, cache locality, cleanup/write amplification and measurement gates. No production database or cache settings were changed.
- Added migration/idempotence, editorial round-trip, blank-copy, preview, admin authorization, publish validation and no-Discord-send coverage. Existing runtime scopes, cookies, retention and deletion implementation remain unchanged; both legal routes were reviewed and updated together.

## 2026-11-22 — Frozen Bun and npm lockfile verification

- Reproduced the reported Cloudflare failure with Bun 1.4.4 against the latest layout commit: its Bun lockfile moved `tsx` to development dependencies and omitted `wrangler` while the manifest retained their intended groups. Preserved the layout changes and kept `tsx` as a runtime dependency.
- Regenerated dependency locks against the manifest and recorded the tested Bun version in `.bun-version`. Added `check:lockfiles` for Bun frozen resolution and an npm clean-install dry run.
- Added an independent clean Bun frozen-install/build/Worker verification job alongside npm CI; both now gate GitHub Actions deployment jobs. Connected Cloudflare Builds remains independently triggered, so this does not claim a CI gate over its automatic build.
- Made ordinary lint fail early on dependency version/group drift in either lockfile; regression cases cover the reported `tsx` move, missing `wrangler`, stale npm versions and malformed JSONC.
- Added dependency-change instructions to AGENTS.md and README.md so versions and dependency groups must remain synchronized across both generated locks. No runtime, OAuth, data collection, privacy or Cloudflare setting changes are included.

## 2026-11-22 — One source for the monitoring interval

- Set `STORE_MONITOR_INTERVAL_MINUTES` in `src/shared/appConfig.ts` to 15, matching the owner's externally managed job. Existing derived API values, Discord help/template variables, local check cooldowns and website labels share that source.
- Removed the homepage-only frequency override from the Pages editor and rendering. Legacy saved cadence fields normalize to the shared value; other page settings remain intact. Updated the Rich Presence preview to use the same interval.
- Refresh recognized built-in Features workflow cadence text from older saved pages without changing custom wording, delivery estimates or independent automation cooldowns. Updated monitoring guidance to describe the external trigger accurately.
- Documented that changing the shared variable does not reschedule external jobs or the separately declared legacy GitHub workflow. No external scheduler, Cloudflare variables, Discord messages or deployment were changed.
- Reviewed both legal page components: this change does not alter OAuth scopes, collected data, cookies, logging retention, third-party integrations or deletion behavior, so policy changes are not required.

## 2026-11-22 — Discord vehicle announcement previews for operators

- Corrected the Server Manager Vehicle Cards tab to show the shared Discord announcement preview instead of the public website VehicleCard. Dashboard responses now include the saved in-stock and sold-out announcement formats so operator previews use the same configuration as delivery.
- Added read-only in-stock/sold-out examples, stock-state disclosure, message/gallery/action-link annotations, and a server-focused delivery diagram. No configuration changes or Discord sends occur when changing examples.
- Kept the announcement author row wrapping on narrow screens and displayed every gallery image included in the generated payload rather than stopping at four.
- Added rendered-markup regression coverage for both stock states, published template selection, annotated Discord regions, full galleries, and the empty catalog. Extended the dashboard regression to verify the saved announcement formats are returned.


## 2026-11-22 — Borderless translucent sidebar

- Removed desktop/sidebar drawer outlines and brand/nested-navigation dividers; added translucent Zinc surfaces with backdrop blur and a lighter drawer-only scrim through an optional shared-dialog overlay class.
- Replaced outlined active navigation items with subtle neutral fills, retained the current-page marker and keyboard focus rings, and removed hover movement so labels stay aligned. Existing routes, group expansion, collapsed tooltips, and drawer dismissal remain intact.


## 2026-11-22 — Keep vehicle image badges focused on stock

- Removed prices from stock badges over vehicle images and expanded-detail headings to avoid repeating pricing. Prices stay with the lower stock text for signed-in members, including available and archived listings. Manual pricing controls and anonymous price restrictions remain unchanged.

## 2026-11-22 — Verified price capture in both store monitors

- Fetch package pricing for known listings as well as newly discovered packages while keeping preserved historical metadata intact. Missing or blocked pricing leaves previously recorded amounts unchanged.
- Fixed the external monitor's undefined price variable, which caused successfully fetched package details to fall back to placeholders. Added a standard-library parser for explicit amount/currency metadata and structured offers, and made Worker metadata extraction independent of attribute order.
- Added offline regression coverage for both scan paths, known/new packages, structured offers, invalid or absent prices, submission payloads, and stored-price preservation.

## 2026-11-22 — Manual vehicle price metadata and inline stock pricing

- Added administrator-only pricing controls in Vehicle Metadata for entering/correcting an amount and currency, hiding a price, or reverting to the recorded store price. Manual values persist independently of store refreshes and support archived vehicles with previously missing prices.
- Overlay manual values in the existing authenticated private/no-store price response using a batched override read. Public listing metadata and anonymous responses never expose manual price fields. Price-only changes do not dispatch Discord messages.
- Place available and sold-out prices beside the stock label on homepage/archive cards and expanded details. This intentionally extends the earlier in-stock-card-only display rule; sign-in remains required. Existing presentation-guide edits are preserved separately.
- Extend price tests for manual precedence, clear/reset behavior, validation, member API output and administrator write authorization.

## 2026-11-22 — Operator presentation guides

- Added Live Widget and Vehicle Cards tabs to server management, with shared-renderer previews, accessible selectable annotations, and a responsive store-to-delivery diagram.
- Kept operator formatting read-only, resolved the server’s configured widget preset automatically, and retained explicit deployment, refresh, move, and removal actions. Changing the destination resets deployment confirmation.
- Removed the eight-record dashboard preview cap so widget summaries and ordering use the complete catalog, matching deployment input. Preserved existing server-side authorization, channel permission checks, mention suppression, and configuration-save isolation.
- No OAuth scopes, collected data categories, cookies, retention, third-party services, or deletion behavior changed; existing legal disclosures remain applicable.


## 2026-11-22 — Clearer player and server-owner language

- Applied the approved copy review to homepage, Features, About, vehicle cards/history, sign-in, server settings and Changelog descriptions. Replaced infrastructure language with familiar benefits, removed unsupported immediacy/permanence/setup-time guarantees, and described the homepage as recent listings rather than the entire archive.
- Refresh exact legacy default phrases during normalization of saved public page content so existing defaults receive the improvements without overwriting independently written text, changing layout settings, or modifying legal content. The refresh is idempotent and requires no database migration writes.
- Label current pricing as Recorded store price, retain Last listed price for archived records, and move HTTP diagnostics behind Technical Details. Preserve pricing authorization, availability logic, and existing controls.
- Added regression coverage for saved default updates, custom wording and legal text preservation, layout retention, idempotence, and non-mutation of incoming configuration.

## 2026-11-22 — Expanded vehicle close control

- Anchor the expanded listing close button to the header's top-right corner instead of a wrapping flex row. Reserve horizontal space for its 40px target on mobile and desktop, and allow long listing content to wrap without overlapping the control.
- Preserve the existing accessible label, keyboard behavior, and return-to-history handler.

## 2026-11-22 — Authenticated listing prices

- Capture explicit structured store amounts/currencies in both monitors and validate them on ingestion. Preserve the last verified price when stock is archived or a response omits pricing; never infer a currency or invent a price.
- Serve prices through a separate authenticated, private/no-store endpoint. Public listing payloads and shared homepage caches contain no structured pricing. A session-scoped, deduplicated client query displays prices only for signed-in members.
- Show prices on cards only while in stock; archived detail views retain a clearly labeled last-listed price. Unavailable pricing is omitted. Added validation, archive preservation, authentication, and cache-header coverage.

## 2026-11-21 — Cohesive dashboard layouts and website appearance

- Introduced shared responsive summary metrics and replaced oversized summaries on Administrator Overview, Bot Control, Status Widgets, and Server Manager. Four metrics use a mobile two-column layout; three-metric groups adapt without narrow unreadable cards. Moved overview shortcuts into a disclosure so delivery activity is closer to the top.
- Shortened operational descriptions and grouped secondary actions in keyboard-accessible menus while retaining their pending guards and handlers. Added explicit review dialogs for bot-wide synchronization and refreshing all widget messages, without changing the underlying operations.
- Reworked mobile Connected Servers rows around identity, channel names, environment, and widget state. IDs/copy actions remain available in expandable connection details, with a single clear log action. Prevented overlapping manual server refresh requests.
- Standardized card spacing, focus/invalid-input states, skip links, mobile text entry sizes, header hierarchy, and public section/footer rhythm. Added safe avatar/decorative-image failure fallbacks and readable route-not-found/loading-failure recovery.

## 2026-11-21 — Expanded icons, personal appearance, and editor safety

- Expanded the allowlisted site catalog to 204 Lucide icons plus No icon, preserving every existing saved key. Added category/purpose keyword search, match counts, explicit selection state, reset controls, and arrow/Home/End keyboard browsing. Icons remain explicit vector imports rather than arbitrary markup or the entire icon package.
- Added personal Compact/Comfortable spacing and Focused/Wide content controls. Choices persist only in browser memory across navigation and reset on reload; they do not alter server settings or published pages. Added local page/tool search with Ctrl/Command K, keyboard navigation, and administrator-only destinations filtered by the current session.
- Added validated section content widths, icon sizes, and primary/outline button styles to Pages, using the same renderer for preview and publication. Mobile previews start collapsed and can be shown/hidden without losing content.
- Protected Pages against navigation during unsaved/pending work and against editing fallback defaults after an initial load failure. Failed refreshes retain prior data, retry states have explicit recovery, and canceling edits clears stale mutation failures in Pages and Release Notes.
- Updated both policy pages to distinguish in-memory personal choices, local navigation search, and administrator-published appearance. Added regression checks for saved-icon compatibility, every catalog entry's SVG rendering, keyword/category search, and safe/idempotent section-option normalization.

## 2026-11-21 — Backfilled member release history

- Added member-facing releases for November 16–20, dated from the original repository commits. Grouped related changes by day and described their visible benefits rather than publishing internal implementation or deployment details.
- Added the previously undocumented November 21 Discord presence controls, profile/contact presentation, and login-popup fix. Preserved all existing release versions, dates, and content so website editor overrides remain effective.
- Regenerated the bundled release catalog from the marked source section. Historical dates describe when changes entered the repository; they do not assert a separately verified production deployment date.

## 2026-11-21 — Organized sidebar and dependable homepage navigation

- Unified mobile and desktop branding into one accessible homepage link, including the icon-only state. The mobile title previously contained no link. Removed the redundant bottom Public Homepage shortcut and kept branding outside the scrollable navigation area.
- Reorganized administrator tools into Discord & Servers, Listings & Media, Website & Content, and Monitoring & Testing disclosures, with Overview directly accessible. Active routes (including the legacy hero editor) open their group and highlight their link; manually selected groups and desktop collapse choices survive in-app navigation without cookies or browser storage.
- Added short grid-height/opacity disclosure transitions, rotating chevrons, restrained hover movement, focus indicators, and reduced-motion alternatives. Closed groups are inert and hidden from assistive technology; disclosure buttons expose expanded/control state.
- Collapsed desktop groups open keyboard-accessible menus with tooltips instead of flattening every administrator link into a long icon rail. Sidebar navigation scrolls independently within the viewport, and route changes reveal the active link without moving the main page.
- Kept the full product title, neutral Zinc presentation, shared navigation primitives, and existing administrator authorization boundaries.

## 2026-11-21 — Isolated recovery, permissions, and exact test previews

- Fixed widget failure isolation: a deleted or inaccessible widget no longer skips subsequent widgets in its server. Pin PUT 404 responses remain failures rather than setting a successful pin flag.
- Added per-operation failures, check/success timestamps, sticky eligibility, and manager-authorized event/widget recovery. Targeted retries share the monitoring lease, use the verified catalog, and never dispatch listing alerts or rerun unrelated operations. Removed-widget errors and pending moves are cleaned from tracking.
- Added read-only channel/event permission checks and save-time validation for newly enabled options, with channel-specific remediation. Configuration saves still never post Discord messages.
- Reconcile test-event status with Discord. Persist exact previews in bounded database chunks for ten minutes and require matching settings/server at the deploy API; expired previews are rejected and cleaned during later generation. Real-event tracking remains isolated.
- Added a bounded fifteen-minute in-memory cover cache keyed by composition, images, and archive ETags. Failed covers are not retained, image replacements invalidate prior covers, and metadata failures fall back to normal rendering.
- Updated both legal pages for permission checks, explicit recovery, operation status, and temporary preview retention.

## 2026-11-21 — Faster navigation, persistent archive views, and safer release editing

- Load route components on demand. The main JavaScript entry decreased from approximately 1.17 MB to 252 KB before compression; shared dependencies and page code remain separate loads.
- Debounce archive searches by 350 ms and preserve validated query, stock filter, and page in the URL through reload, detail navigation, and browser history.
- Protect release-note drafts/pending saves with a leave/stay dialog and browser unload protection. Conditional database inserts prevent concurrent release creation from overwriting a winning version.
- Refresh the member Changelog every minute while open, on focus/reconnect, and through a refresh action with a visible timestamp.
- Added regression coverage for failure isolation, scoped recovery, missing pins, external event completion, exact preview reuse/binding/expiry, cover invalidation, permission remediation/authorization, and concurrent creation. Local browser checks cover archive navigation, unsaved edit protection, and Changelog refresh without external Discord mutations.

## 2026-11-21 — Automatic website release publication

- Made the explicitly marked website section below the repository source for bundled member release notes. Production builds and local startup generate a validated JSON catalog, so a deployed release appears automatically without a separate administrative publish action or database migration.
- Kept internal engineering entries outside the published block. Enforced unique versions, valid dates, supported sections, and existing content limits; malformed public entries fail the build rather than being silently omitted or truncated.
- Added a freshness check to validation so repository copy and its generated catalog must be committed together. Existing website editor overrides and withdrawn drafts continue to take precedence for their version.
- Added regression checks for source isolation, duplicate versions, malformed entries, generated catalog freshness, and automatic availability through the member release loader.

## 2026-11-21 — Structured public pages and reliable editing

- Added independent homepage eyebrow visibility, intentional blank text, Lucide/no-icon selection, and restrained appearance presets. Hiding the hero or badge retains all saved content.
- Added display-only Scheduled Store Check controls: automatic cadence, custom label/minutes, and visibility. Monitoring intervals and verification rules remain unchanged.
- Extended Home, Features, and About with structured paragraph/CTA sections, safe destinations, icons, visibility, ordering, duplication, removal, and per-section reset. Existing feature cards can now be removed down to an empty list without silently restoring defaults.
- Added blur/debounced autosave, retryable failures, manual save/cancel fallback, prominent save-state feedback, unload protection, and reconciliation that preserves edits across page tabs and requests.
- Added atomic D1 JSON-path page saves to preserve unrelated page/template settings during concurrent edits and skip unchanged saves.
- Replaced width-limited previews with iframe viewports rendering the shared public components at Desktop 1280px, Tablet 768px, and Mobile 375px. Removed preview-only hero sizing so breakpoint and typography behavior follows the public renderer.
- Collapsed feature-card forms into individual editing panels, added card-level restore controls, and preserved the required legal sections.

## 2026-11-21 — Server manager Discord customizations

- Added a per-server Customizations tab, independent of notification channel/role settings and widget deployment controls. Only server managers can save it, saves preserve existing settings, and saving never posts messages or creates events.
- Added opt-in pinning for new active listing alerts and live widgets. Widget pin state persists so unchanged monitoring runs do not repeat pin operations.
- Added sticky-widget placement checks during authoritative monitoring with a 15-minute cooldown, recent-message inspection, mention suppression, and one registry record per deployment. Replacement payloads persist temporarily in D1 so a failed send can be retried after deletion.
- Added tracked Discord event create/update/start/end behavior, recovery of a prior create response, independent sold-out cleanup, error feedback, and a D1 lease to serialize overlapping automation runs.
- Added reusable server-side 1/2/3-column PNG cover generation with central 50% crops, preferred third image slots, fallbacks, direct R2 archive reads, and one generated cover reused across servers in the same sync. WebP decoding uses a bundled Worker Wasm module and a Node-compatible initializer.
- Preserved widget render-version metadata in storage to stop unnecessary synchronization work. New automation state never writes to KV; existing D1 import markers continue to prevent repeat legacy reads.
- Synchronized the dependency lockfile, added a local Wrangler build check, made SQLite tests close file handles before Windows cleanup, and added regression coverage for authorization, concurrent saves, empty/hidden content, unsafe destinations, composite pixels, WebP decoding, event lifecycle, sticky recovery, and zero routine KV operations.
- Added tests and Worker bundling checks to deployment CI so a successful frontend build alone cannot publish broken server integration code.

## 2026-11-21 — Shared dashboard responsiveness and presentation

- Collapse the desktop sidebar automatically below 1280px, preserve manual control, and keep mobile drawer labels visible even when the desktop sidebar is collapsed.
- Use available main/card widths for responsive form grids and heading/action groups. Shared cards, selectors, tab panels, and implicit grid tracks now shrink safely instead of forcing horizontal page overflow.
- Keep Bot Control identity/status rows compact and wrapping, and allow long copyable endpoint URLs to remain accessible at 320px.
- Stack shared tables into labeled row cards below 40rem of available width while retaining row controls, copy actions and pagination. Sortable header controls remain visible and table roles remain explicit.
- Keep compact 16–20px card spacing, Zinc colors, Plus Jakarta Sans and Lucide icons. Clarify change-only Status Widget synchronization separately from optional sticky placement.
- Record implementation behavior, remaining necessary legacy KV usage, local validation evidence, and the post-deployment Discord/zoom acceptance checklist in docs/validation/implementation.md.

## 2026-11-21 — Deployment installation and CI startup fixes

- Updated bun.lock alongside package-lock.json so Cloudflare Workers Builds can install the added Wrangler dependency with Bun's frozen-lockfile mode.
- Extracted the Node-only local SQLite adapter into src/localD1.ts. Tests import this side-effect-free adapter instead of initializing the preview server and opening a shared on-disk database, preventing parallel Linux test processes from racing on SQLite startup.
- Kept the preview server's existing database path explicit and preserved the same D1 adapter behavior. The application test suite, TypeScript validation, and production build pass after extraction.

## 2026-11-21 — Purpose and usage documentation

- Expanded the README with the application's purpose, visitor workflows, Discord setup and commands, manager customizations, admin Pages usage, Node setup, bindings/secrets, and verification commands.
- Documented both frozen lockfiles and distinguished connected Cloudflare Builds from manually dispatched production GitHub Actions deployment.
- Clarified actual monitoring cadence versus display-only settings and identified remaining deployed Discord/zoom acceptance work.

## 2026-11-21 — Quiet Components v2 sticky replacements

- Omit legacy content/embed fields when replacing Components v2 widgets so Discord accepts the component-only payload.
- Set Suppress Notifications on sticky replacements in addition to disabling mentions, reducing channel notification noise.
- Extend the sticky-send failure/recovery regression test to assert the Components v2 payload and notification flags.

## 2026-11-21 — Time-limited Discord event simulator

- Added a Listing Event Simulator to Admin Testing for marked Test servers, including servers without a notification channel. Production targets and non-administrator callers are rejected server-side.
- Added a selectable maximum of 1/2/3 vehicles, a 1–60 minute event lifetime, and generated cover previews using the same third-slot/fallback/center-crop composite renderer as real events.
- Use current vehicles first and archived vehicles as clearly labeled simulations. Optional repeated samples fill a three-column cover when the archive has fewer distinct vehicles.
- Require explicit preview and deploy actions, show the simplified vehicle-name event description and cover, and expose tracked status, Discord event links, and manual early ending. Discord's external-event end time handles automatic expiry independently of monitoring cadence.
- Keep test event IDs, expiry times and deployment request IDs in separate D1 records. Serialize operations, reuse deployment requests, recover interrupted creation/start attempts, and prevent overlapping active test events without changing live event tracking, listing stock, alert history, roles, or customization settings.
- Updated fixed privacy/terms disclosures for test-event state, documented usage, and added tests for production/auth restrictions, bounded input, 1/2/3 cover previews, lifetime fields, retry recovery, duplicate prevention, early ending, real-event isolation, and zero routine KV operations.

## 2026-11-21 — Multi-vehicle event preview resource fix

- Reproduced the failed two-vehicle request and identified a platform resource-limit response rather than a normal application validation error.
- Render full-resolution sources one at a time into the final canvas instead of retaining every decoded source. Repeated sample columns reuse already-painted pixels and avoid extra image reads/decodes.
- Replace per-pixel temporary array allocation and repeated coordinate math with precomputed columns and direct RGBA copying.
- Use native streaming PNG compression with standard PNG chunks/checksums instead of synchronous JavaScript deflate, preserving 960×540 output, center crops, transparency and third-slot image fallback.
- Added a high-resolution two/three-column regression covering native PNG decoding, pixel colors and repeated-source read avoidance. TypeScript, all 43 tests, the production build and Worker dry run pass.

## 2026-11-21 — Versioned member Changelog

- Added an authenticated Changelog page linked from dashboard navigation and the account menu. It presents readable, detailed release notes organized into Highlights, New additions, Improvements, and Fixes.
- Added an administrator Release Notes editor for adding versions, editing release dates, introductions and section entries, previewing the member layout, saving drafts, publishing updates and withdrawing a version from member view.
- Seeded an editable user-facing release focused on visible benefits and features, omitting implementation tools, providers and infrastructure details.
- Store versions independently, require login for member reads, enforce administrator-only editing, and exclude draft content from member API responses. Updates preserve other versions and introduce no KV operations.
- Added regression coverage for safe content/version/date validation, publication and draft isolation, independent updates, authentication, write authorization, duplicate-version handling and zero KV usage.

## 2026-11-21 — Discord presence, profiles, and login improvements

- Added configurable bot presence and synchronization after saving its settings (44ca3f4, 3f135f8, 7aca09c).
- Refined Discord profile cards and the account menu, and added the About contact card with a GitHub link (15d68f4 through 751d81c).
- Opened the Discord login popup synchronously from the login action to avoid browser popup blocking while retaining full-page fallback (eb2756e).

## 2026-11-20 — Public page editing and delivery recovery

- Added public Features/About pages and unified page editing, expanded widget and announcement controls, and added recovery from existing Discord messages (b2a1ce1).
- Consolidated monitoring configuration and changed widget synchronization to use catalog changes and shared snapshots (6f1f2f6). Subsequent storage work retained compatibility with historical records and media (f6d6a33).

## 2026-11-19 — Live widgets and server management

- Added interactive stock widgets and a preview/confirmation flow for explicit deployment (c7c808e, 98d7617).
- Expanded server management, widget controls, command registration diagnostics, and bot readiness checks (ea52021, ea3a783). Added public presentation data and page metadata (be1a97f).

## 2026-11-18 — Listing inspection and monitoring visibility

- Added catalog/status snapshots and monitoring attempt logs, with improved logout handling (f854ee2, ed80550).
- Refined homepage filters and listing metadata, added preview-to-inspect behavior and time-limited badges, and paginated administrative logs (46a58cd, e78973d). Added the interactive creator profile card (ab564a4).

## 2026-11-17 — Web dashboard and searchable history

- Introduced the shared React interface, operator dashboard, member history page, and dedicated administrative pages (24bd6a8).
- Improved stock verification and store-check feedback during the day's monitoring revisions. Avoid publishing historical timing values because the cadence changed again in later updates.

## 2026-11-16 — Initial listings, Discord setup, and preserved history

- Introduced Discord commands, listing announcements, galleries, and the public listing showcase (f58c8fd, 9f5440d, 21f9c17).
- Fixed Discord sign-in, separated operator and creator dashboards, and added server-specific announcement settings (560c419, 3308979, 502e8b4, 07f9a08).
- Preserved verified listing history on failed or unrecognized store responses rather than treating them as confirmed sell-outs (4f3c818).

## Website release notes

Only releases inside the markers below are automatically published to signed-in members with the application deployment. Keep this copy focused on user benefits; internal engineering notes belong above. Each version is unique and uses the heading format shown below. Website editor overrides (including withdrawn drafts) take precedence for the same version.

<!-- website-releases:start -->

## 2026.12.11.4 | 2026-12-11 | Check Discord drop activity now

Open the Windows app to check stock and confirm what Discord received.

### Improvements

- Turn on personal activity from Settings and check it without waiting for the next scheduled poll.

## 2026.12.11.3 | 2026-12-11 | Reliable Windows update checks

The Windows tray can reach the official release feed on affected installations.

### Fixes

- Use a current secure connection for checking and downloading verified updates.

## 2026.12.11.2 | 2026-12-11 | Personal drop activity on Windows

The Windows tray can show the number of new limited vehicles on your Discord profile.

### Improvements

- Keep the count up while vehicles are available and clear it when they sell out, without changing your custom status.
- Automatically install verified updates when opening the tray app, and quietly restart it every three hours.

## 2026.12.11.1 | 2026-12-11 | Correct details on new vehicle drops

New listings can show the full store description and separate livery badges.

### Fixes

- Read the description and price from the store's current vehicle page layout.
- Show livery counts separately from cosmetic options when the store lists both.
- Show only the date and time of the edit in updated announcement footers.
- Show only the three newest vehicles on the homepage; View All Vehicles opens the full archive.
- Put public navigation beside the account menu and remove search from the public header.

## 2026.12.10.1 | 2026-12-10 | More complete vehicle listings

New vehicle cards and alerts can pick up more of the store's listing details automatically.

### Fixes

- Read full vehicle descriptions and show a price when the store provides one with a clear currency.
- Recognize more ways the store describes custom sound, customization counts, and other listed features. Manual edits still take priority.

## 2026.12.08.1 | 2026-12-08 | Easier Windows presence setup

The optional Windows app can now verify its connection before saving the setup.

### Improvements

- Set up or reconnect the Windows presence app from its tray menu without changing store alerts.

## 2026.12.07.1 | 2026-12-07 | Keep Discord activity in sync

Discord activity can use the same formatting and store checks as the dashboard.

### Fixes

- Respect saved activity templates, including the text and check time, without changing release alerts.

## 2026.12.06.1 | 2026-12-06 | Protect release alerts

The optional bot profile activity is paused so it cannot interrupt new release alerts. Your saved settings and separate status card are preserved.

### Fixes

- Keep release monitoring separate from the bot’s profile status.

## 2026.12.04.4 | 2026-12-04 | Use your own community invite URL

Join the Discord accepts any valid HTTPS link, including short links and custom domains.

### Fixes

- Save and publish a community link without changing the Add to Discord button.

## 2026.12.04.3 | 2026-12-04 | Edit the homepage community invite separately

Pages now has a dedicated destination for the Join the Discord button. It does not affect Add to Discord.

### Fixes

- Keep your existing community link, or leave the field blank to use the generated Platform Server invite.

## 2026.12.04.2 | 2026-12-04 | Separate bot installation and community invites

The homepage buttons now do different things: Add to Discord installs the bot, and Join Discord opens the community invite.

### Fixes

- Keep the bot install button separate from the See it in Action section, even on previously published pages.

## 2026.12.04.1 | 2026-12-04 | Discord sign-in returns you to the dashboard

Signing in from a normal browser tab now opens your signed-in dashboard directly after Discord authorizes you.

### Fixes

- Keep your session when returning from Discord, without requiring popup sign-in.

## 2026.12.03.11 | 2026-12-03 | See the watcher in action on Discord

Join the public Everfall Limited Watcher server from the homepage to see release alerts before adding the bot to a server you manage.

### Improvements

- The homepage editor lets the site owner choose where the community invitation appears.
- The public server’s welcome message includes an install button that requests the same permissions as the website.

## 2026.12.03.10 | 2026-12-03 | Discord widgets reflect the last sellout

The widget no longer keeps its in-stock styling when the last available vehicle sells out.

### Fixes

- Switch to the configured sold-out accent and feature a recent sold-out listing when nothing is in stock.

## 2026.12.03.9 | 2026-12-03 | In-stock Discord listings keep their verification time current

Existing listing announcements update after a successful stock check even when the archive is temporarily unavailable.

### Fixes

- Keep Last Verified current on in-stock announcements and update the same post when a sellout is confirmed.

## 2026.12.03.8 | 2026-12-03 | Discord widgets keep up with stock checks

Existing widgets update alongside listing announcements and feature an in-stock vehicle when one has artwork.

### Fixes

- Keep widget check times and configured stock indicators up to date without losing existing listing details.

## 2026.12.03.7 | 2026-12-03 | Discord stock updates keep your configured styling

Stock-only repairs use your configured status dot and accent without replacing your manually edited details.

### Fixes

- Apply the sold-out dot, accent, and confirmed verification time even when the archive is unavailable.

## 2026.12.03.6 | 2026-12-03 | Discord sellouts keep manual listing details

Stock updates preserve the details already shown in Discord.

### Fixes

- Keep manually edited quantity and cosmetic tags when an announcement switches to Sold Out.
- Update identifiable older widgets without replacing their published copy or re-pinging members.

## 2026.12.03.5 | 2026-12-03 | Confirmed sellouts stay visible

Verified sellouts remain visible even when the archive is temporarily unavailable.

### Fixes

- Keep sold-out vehicles and their galleries visible, and use confirmed stock changes in existing Discord messages.

## 2026.12.03.4 | 2026-12-03 | Full galleries during archive outages

Verified listings retain all of their supported gallery images when the archive is temporarily unavailable.

### Fixes

- Keep full listing galleries when the archive is temporarily unavailable.
- Refresh existing tracked Discord announcements and widgets from verified checks while the archive catches up, once their message settings have been saved.

## 2026.12.03.3 | 2026-12-03 | Live listings stay visible during archive outages

The site can show verified new listings while the archive catches up.

### Fixes

- See verified in-stock vehicles and open their details even when the archive is temporarily unavailable. If store verification stops, the site shows saved history instead of marking old stock as current.

## 2026.12.03.2 | 2026-12-03 | Choose your notification role source

Server settings now separate which roles receive listing pings from whether members can toggle those roles themselves.

### Improvements

- Choose existing mention roles or the managed silver EF Limited role in operator and Admin settings.
- Keep existing roles for ordinary announcements even when the bot cannot assign them. Member toggles still require eligible roles below the bot and the correct permissions.
- Selecting existing roles does not create or change roles. Clear custom mention selections before setting up a managed role.

## 2026.12.03.1 | 2026-12-03 | Notification role setup follows Discord ordering

Notification role setup now recognizes the full role order shown in Discord.

### Fixes

- Recognize notification roles below the bot even when Discord gives them the same position number.
- Clarify that new installations request role-management access while existing server permissions stay unchanged.

## 2026.12.02.4 | 2026-12-02 | Choose your listing notification pings

Members can now choose whether they receive listing pings when their server enables the option.

### Improvements

- Use “Toggle Notification Ping (for me)” below a listing to subscribe or unsubscribe. Only you see the confirmation.
- Server operators and the site administrator can enable member controls. Existing mention roles are reused; servers without one can use a silver EF Limited role.
- Existing servers with no mention role receive a one-time setup. Future servers must enable it manually.
- Preview and confirm an optional change to existing role names and colors. Roles above the bot cannot be managed.
- Listing refreshes keep the assigned notification roles visible and restore missing role mentions without pinging members again.

## 2026.12.02.3 | 2026-12-02 | Current check times on live widgets

Live widgets now keep their store check time current while stock stays the same.

### Fixes

- Last Checked uses the latest successful store check instead of an older saved vehicle timestamp.
- Successful checks refresh existing widgets even when no listings change. Widget Last Updated still shows when the widget itself was refreshed.

## 2026.12.02.2 | 2026-12-02 | Fresh check times on in-stock announcements

Discord announcements now keep you informed while a vehicle remains in stock.

### Improvements

- In-stock announcements refresh their Last Checked time after each successful store check.
- Updates edit the existing message without reposting it or pinging roles. Failed checks keep the last verified time.

## 2026.12.02.1 | 2026-12-02 | Embed Manager saves restored

Discord templates can be saved again without touching website drafts.

### Fixes

- Save announcement and live widget templates directly from Embed Manager.


## 2026.12.01.7 | 2026-12-01 | Consistent online indicators

The Store Monitoring card now uses the same pulsing green dot as Bot Online.

### Fixes

- The dot pulses only when store monitoring is online.


## 2026.12.01.6 | 2026-12-01 | Clearer store status cards

The homepage no longer repeats store check details across both cards.

### Improvements

- See the check schedule and timestamp on the left and the monitoring status on the right, with both cards centered.


## 2026.12.01.5 | 2026-12-01 | A steadier homepage hero

The homepage stays in place as its messages change.

### Improvements

- Store status and scheduled checks sit side by side in evenly sized cards, including on phones.
- Adjust the hero’s gradient colors and direction, headline weight, highlight color, and optional background animation in Pages.


## 2026.12.01.4 | 2026-12-01 | Cleaner website editor

Publishing controls now stay in the Pages editor.

### Improvements

- Website publishing now stays in Pages, with more space between the publishing card and the editor tabs. Overview opens directly to operational stats.

## 2026.12.01.3 | 2026-12-01 | More control over your website

Website changes can now be prepared privately and published when ready.

### Improvements

- Preview page changes, review edited fields and restore an earlier website revision.
- Customize navigation, user menus, monitoring labels, page appearance and additional public pages.
- Place supported modules between existing sections and insert live values without memorizing placeholders.
- Keep saved website content available during an interruption while live monitoring information shows its own status.

## 2026.12.01.2 | 2026-12-01 | Simpler server embed previews

See your server’s configured embeds without extra explanations.

### Improvements

- Live widget and vehicle announcement previews now show the message directly, without line-by-line callouts or process diagrams.
- Choose a vehicle and switch between in-stock and sold-out previews using the current announcement formats.


## 2026.12.01.1 | 2026-12-01 | Set your bot activity for each monitoring phase

Bot Control lets you choose what the bot shows as store checks and release alerts progress.

### Improvements

- Preview the Discord status and text for each phase, choose which optional phases appear first, and set how long release results stay visible.
- Save and lock your activity settings until you choose to unlock them.

## 2026.11.30.5 | 2026-11-30 | Release alerts continue during archive interruptions

Verified new vehicle alerts can reach Discord while the website history catches up.

### Improvements

- The Store Monitoring box shows the latest check and indicates when a history update is pending.
- Release history saves the original check and Discord delivery details when the archive becomes available.

## 2026.11.30.4 | 2026-11-30 | Clearer live store status

Discord and the homepage now show when live store updates are temporarily unavailable and when they resume.

### Improvements

- The bot switches to Idle during a monitoring interruption and returns to Online after a successful store check.
- The Store Monitoring box preserves the last check time and shows when stock was last verified during an interruption.

## 2026.11.30.3 | 2026-11-30 | Vehicle history stays visible during outages

Saved sold-out vehicles and their photo galleries remain available when live history is temporarily unavailable.

### Improvements

- The homepage and History show a labeled saved archive and offer a way to retry live history.

## 2026.11.30.2 | 2026-11-30 | Faster vehicle browsing and clearer Discord updates

Vehicles load sooner on the homepage, and server managers can check and repair their Discord announcements from vehicle details.

### New additions

- Server managers can open the original Discord announcement from a vehicle’s Technical Details and retry a missed sold-out update.
- The monitoring dashboard summarizes recent checks and deliveries and flags vehicle details or photos that need attention.

### Improvements

- The homepage starts loading vehicles sooner and uses smaller covers. Full-size photos are still available in the gallery.
- The watcher can catch up a missed sold-out edit on the original announcement without pinging members again.

### Fixes

- A loading failure shows a Retry button. If the archive was already loaded, its vehicles stay visible during a failed refresh.

## 2026.11.30.1 | 2026-11-30 | Safer handling of uploads and website files

The standalone website server now checks upload sizes and file locations more carefully.

### Fixes

- Oversized requests receive a clear size-limit response instead of continuing to consume server memory.
- Website files must stay inside the public build directory.

## 2026.11.30 | 2026-11-30 | Safer sign-in and isolated test notifications

Sign-in and server controls now apply stricter checks to protect your account and keep tests out of production servers.

### Fixes

- Popup sign-in accepts completion only from the active login window on the application website.
- Settings and maintenance actions reject unrelated websites trying to act through your browser.
- Test notifications can only be sent to servers designated Test, with a clear explanation when the action is unavailable.

### Improvements

- Privacy and Terms explain the sign-in security checks.

## 2026.11.29 | 2026-11-29 | Store timing and Discord status controls

Keep website timing and Discord activity aligned with your store checker.

### New additions

- Set the expected store-check interval in Pages → Shared content.
- Show “Last Checked” with an Eastern Time clock directly in your bot's activity name.
- Choose Eastern Time, fixed EST, or UTC; use a 12-hour or 24-hour clock and optional seconds.
- Insert check time, date, source, interval, and next-check variables into activity text or status cards.

### Improvements

- Recorded checks refresh the bot status promptly, including checks received from the external monitor.
- Activity previews use the latest recorded check. A failed check remains distinct from a successful stock verification.
- Website timing labels and Discord countdowns use the shared expected interval. Your external checker's schedule is still managed separately.

## 2026.11.28 | 2026-11-28 | More control over your website content

Edit more of your website in Pages, with shorter default copy and complete legal-document previews.

### New additions

- Shared content controls let you change footer text, member-page introductions and creator-section visibility.
- Additional Features text can now be edited or cleared from the page editor.

### Improvements

- Privacy Policy and Terms of Service use one editable document each, including clauses that were previously fixed.
- Legal changes require a review and publish action, so unfinished edits stay out of the published page.
- Public pages use clearer, shorter default descriptions and fewer repeated content requests.

### Fixes

- Clearing optional page text keeps it blank after saving.
- Oversized or incomplete legal documents report a validation error instead of silently losing text.


## 2026.11.22.9 | 2026-11-22 | Consistent monitoring intervals

Monitoring information now uses one shared interval throughout Everfall Limited Watcher.

### Improvements

- Scheduled-check labels, Discord help, message variables and activity previews now agree on the configured interval.
- Removed a homepage-only frequency override that could show a different interval from the rest of the service.

### Fixes

- Updated older built-in workflow descriptions to follow the shared interval while preserving vehicle delivery information and custom page copy.

## 2026.11.22.8 | 2026-11-22 | Preview the Discord vehicle messages your members receive

The Vehicle Cards tab in Server Manager now previews Discord announcements using the published message format.

### Fixes

- Replaced the website vehicle card with the Discord announcement preview, including its message, image gallery, and action links.

### Improvements

- Compare in-stock announcements and sold-out updates without changing stock or sending a message.
- Select explanations to highlight each part of the Discord message and follow how store information reaches your server.
- Preview galleries now show every image included in the announcement.


## 2026.11.22.7 | 2026-11-22 | A calmer, cleaner navigation sidebar

Navigation now feels lighter, with a semi-transparent sidebar and fewer visual interruptions.

### Improvements

- Removed the sidebar frame and section divider lines for a more continuous layout.
- Softened the menu background and active-page highlight while keeping your current page easy to identify.
- Menu labels stay aligned as you move between links, with keyboard focus and mobile close controls preserved.


## 2026.11.22.6 | 2026-11-22 | Cleaner vehicle stock badges

Prices now appear once, alongside the lower stock text, keeping vehicle photos clearer.

### Improvements

- Vehicle image badges show stock status only. Signed-in members can still find the price beside the stock text lower in each card or expanded listing.

## 2026.11.22.5 | 2026-11-22 | More reliable recorded listing prices

Recorded prices can now refresh for returning vehicles as well as newly discovered listings when the store supplies a clear amount and currency.

### Fixes

- Fixed missed prices on known listings and a store-reading error that could discard package details.
- Keep previously recorded prices when a later store response omits pricing or cannot be read.

## 2026.11.22.4 | 2026-11-22 | Add missing vehicle prices and see them beside stock status

Administrators can now add or correct prices for current and past vehicles from Vehicle Metadata, including releases whose prices were not recorded originally.

### New additions

- Vehicle Metadata includes amount and currency controls, with separate actions to save a manual price, hide pricing, or restore the recorded store value. Store checks do not replace manual corrections.

### Improvements

- Signed-in members see prices beside the stock label, such as Sold Out — $25.00, on homepage cards, archive cards, and expanded vehicle details. Signed-out visitors still see stock status without a price.

## 2026.11.22.3 | 2026-11-22 | Preview widgets and understand vehicle cards

Server managers can explore what members will see before deploying a live widget and follow how vehicle listings become cards and Discord updates.

### New additions

- A Live Widget tab shows the configured format with explanations, alongside channel deployment and existing widget controls.
- A Vehicle Cards tab highlights the parts of a card and explains the journey from store information to verified, consistently presented listings.

### Improvements

- Widget previews include the full catalog so summaries and vehicle ordering reflect the available listing data.
- Changing the destination channel clears deployment confirmation so you can review the new destination before posting.


## 2026.11.22.2 | 2026-11-22 | Clearer descriptions and more familiar language

The website now explains features and settings in language aimed at Everfall players, collectors, and Discord server owners.

### Improvements

- Homepage, Features, and About descriptions focus on vehicle alerts, galleries, listing history, and community updates. Wording more clearly reflects scheduled checks and recent listings.
- History labels, sign-in guidance, role notification settings, and save feedback are easier to understand. Recorded prices are clearly distinguished from historical listing prices.
- Technical listing diagnostics are available through an expandable details section, keeping the main vehicle information easier to scan.

### Fixes

- Existing page content that still uses the old default phrases receives the clearer wording. Individually written content, saved layouts, and legal text are preserved.

## 2026.11.22.1 | 2026-11-22 | Easier closing of expanded vehicle listings

Expanded vehicle listings now keep their close control in a predictable position, including on phones.

### Fixes

- The close button stays at the top-right of the listing header instead of wrapping beneath vehicle details. Titles and archive information have their own space so the control remains easy to reach.

## 2026.11.22 | 2026-11-22 | Listing prices for signed-in members

Signed-in members can see recorded store prices alongside available vehicles and retain that information when reviewing archived releases.

### New additions

- Available vehicle cards show the recorded price and currency when you are signed in, including on the homepage. Visitors who are signed out do not receive pricing information.

### Improvements

- Sold-out cards keep their compact appearance. Open the archived vehicle details while signed in to see its last listed price, when recorded. Prices are shown only when the store supplies an explicit amount and currency.

## 2026.11.21.5 | 2026-11-21 | A more compact workspace with more ways to make it yours

Everfall Limited Watcher now brings related information closer together, puts useful controls within easier reach, and offers more ways to shape page content. The refinements extend from server management and administrative tools to public pages, previews, and recovery screens.

### Highlights

- Dashboard summaries use less space on phones, with related counts arranged together. Administrator Overview brings recent deliveries closer to the top, while Bot Control and Status Widgets give their main action a clearer place.
- Choose from 204 icons with category filters, purpose-based search, keyboard browsing, and clear previews. Existing icon choices remain supported, and sections can still use no icon.

### New additions

- Customize your workspace with compact or comfortable spacing and focused or wide content. These choices affect your current browser view only and reset on reload.
- Find pages and tools from the header search button or Ctrl/Command K. Search results reflect the pages available to your account.
- Additional page sections now offer content-width, icon-size, and primary or outline button options, with the same appearance in preview and on the published page.

### Improvements

- Connected server rows emphasize names, channels, and useful status. Technical IDs and copy controls are available through expandable connection details, keeping the main list easier to scan.
- Secondary operations sit in consistent menus. Bot-wide synchronization and bulk widget refresh show what will happen before you continue.
- Public sections and footers have more consistent spacing and typography. Page editors can hide previews while working, and phone previews start collapsed to put editing controls closer to hand.

### Fixes

- Failed requests offer clearer retry paths, and existing information remains available during refresh failures. Page editing pauses if saved content cannot be loaded, protecting published pages from accidental replacement.
- Leaving Pages with unsaved work now offers a stay-or-leave choice. Canceling a failed edit clears stale failure feedback, and unavailable profile images use a clean fallback instead of a broken image.

## 2026.11.21.4 | 2026-11-21 | Smoother sign-in and clearer Discord profiles

Signing in and finding contact information is easier, with clearer Discord profile cards and more control over the bot's visible activity.

### New additions

- Administrators can configure the bot's Discord presence and activity from Bot Control. Saved settings are synchronized with its Discord status.
- The About page includes a creator contact card with profile details and a GitHub link for finding the project.

### Improvements

- Discord profile cards and the account menu have clearer names, profile details, and layouts that adapt to smaller screens.

### Fixes

- The Discord sign-in window opens directly when you select login, reducing popup-blocking problems. Full-page sign-in remains available when the browser blocks the window.

## 2026.11.21.3 | 2026-11-21 | A clearer sidebar with everything closer to hand

Finding the right page is easier with a more organized sidebar. The Everfall Limited Watcher logo and title now take you straight to the homepage on mobile and desktop, so the extra shortcut at the bottom is no longer needed.

### Highlights

- Administrator tools are grouped into Discord & Servers, Listings & Media, Website & Content, and Monitoring & Testing. Overview remains a direct link, and your current page automatically reveals its group.

### Improvements

- Groups expand smoothly, chevrons show their state, and the current page has a clearer highlight. Your open groups and sidebar width choices stay in place as you move between pages.
- The compact desktop sidebar offers labeled group menus, while mobile keeps the title within reach above a separately scrolling list. Keyboard focus and reduced-motion preferences are supported.

### Fixes

- The mobile sidebar title now works as a homepage link, matching desktop behavior. Long navigation lists no longer push the title out of reach.

## 2026.11.21.2 | 2026-11-21 | Easier recovery, dependable previews, and smoother browsing

This update makes server management easier to diagnose and recover, keeps test-event previews consistent with what gets deployed, and helps you return to the exact archive view you were browsing. Release-note editing also gains stronger protection for work in progress.

### Highlights

- A failed widget no longer holds up other widgets in the same server. Managers can retry an individual failed event or widget operation, with clearer explanations of what went wrong.
- Test events now deploy the exact vehicles and cover shown in their saved preview. Previews remain valid for ten minutes, and events ended directly in Discord are recognized when their status is reloaded.

### New additions

- Check Permissions explains missing access before enabling new automation. Server customization panels show the last check, last successful check, and when sticky widgets next become eligible to move.
- Archive searches, stock filters, and page numbers are included in the address, making filtered views shareable and preserving them through reloads and vehicle-detail navigation.

### Improvements

- Pages load their own interface code as needed, and archive search waits briefly for you to finish typing before requesting results. Repeated event-cover previews reuse unchanged images to avoid unnecessary work.
- The Changelog checks for new updates every minute while open and includes a manual refresh control with the last refresh time.
- Leaving the release editor with unsaved changes now offers a choice to stay and finish editing. Creating the same release version simultaneously cannot silently replace the first saved version.

### Fixes

- Missing messages can no longer be recorded as successfully pinned. Failed operations remain visible for diagnosis and recovery.
- Test previews reject changed settings and expired selections instead of silently generating a different cover during deployment. Updating an archived image also refreshes the cached cover.

## 2026.11.21.1 | 2026-11-21 | Release notes that arrive with each update

Keeping up with Everfall Limited Watcher is easier. Member release notes now travel with the update itself, bringing clear explanations of new features and everyday improvements to the Changelog when that update is deployed.

### Highlights

- Published updates can now include their member release notes automatically, helping keep the website Changelog in step with the application.

### Improvements

- Release notes continue to focus on changes you can see and use, with features, additions, improvements, and fixes grouped for easier reading.
- Administrators can still refine published wording or withdraw a version from member view using the existing release editor.

## 2026.11.21 | 2026-11-21 | More control, clearer previews, and easier server setup

This update makes Everfall Limited Watcher more comfortable to use on smaller screens and gives server owners more ways to keep their communities informed. It also brings a more flexible public site and a safer way to try listing events before using them with your community.

### Highlights

- The dashboard now adapts more naturally when space is limited. Navigation, action buttons, forms, and data rows are easier to reach on smaller displays, helping you manage your server without constantly moving sideways across a page.
- Listing events can bring the vehicles in a release together in one place, with a generated cover showing up to three vehicles. Server managers can choose whether to enable automatic events and whether those events should end when the vehicles are no longer available.

### New additions

- Server customizations now include options for pinning new listing messages, pinning the live widget, and keeping the widget closer to recent channel activity. Each server controls its own preferences.
- A dedicated event simulator lets administrators choose a test server, preview one-, two-, or three-vehicle covers, and create a clearly labeled test event for a chosen amount of time. Test events can also be ended early.
- This Changelog keeps members informed with versioned release notes explaining what has changed and how those changes affect everyday use.

### Improvements

- Public pages have more flexible sections, clearer visibility controls, editable icons, and previews for different screen sizes. Hiding a section keeps its saved content ready for later.
- The page editor saves changes automatically and shows whether work is waiting, saving, saved, or needs another attempt. Pages can be edited independently without replacing changes on another page.
- Sold-out widget items take you to the preserved vehicle record. Opening a direct history link shows the full listing immediately, and closing it returns to the archive.

### Fixes

- Improved the handling of high-resolution images when building multi-vehicle event covers, reducing unnecessary image work and keeping repeated test samples efficient.
- Updated labels and status explanations so it is easier to understand when widgets change and which settings affect only the information shown on the website.

## 2026.11.20 | 2026-11-20 | More flexible pages and announcement recovery

This update expands the information available on the public website and gives administrators more ways to manage pages, widgets, and existing announcements.

### New additions

- Dedicated Features and About pages explain what Everfall Limited Watcher does and how it helps communities follow limited vehicles.
- Administrators can manage public page content in one Pages editor and recover announcement tracking from existing Discord messages.

### Improvements

- Expanded announcement and widget controls make it easier to review presentation and manage existing deployments.
- Widget synchronization checks for changes in the verified catalog, reducing unnecessary updates when listing information has stayed the same.

## 2026.11.19 | 2026-11-19 | Live stock widgets for your Discord server

Keep current vehicle availability within reach in Discord with an interactive stock widget and clearer server management tools.

### Highlights

- Live stock widgets bring vehicle availability into a Discord channel and provide interactive controls for browsing listings.

### New additions

- Preview a widget and confirm its deployment before a message is posted to your server.
- Server management tools provide more control over widget deployments and clearer information about server configuration.

### Improvements

- Administrators can review bot readiness and command registration to help diagnose setup problems.
- Public pages include clearer page descriptions and link-preview information when shared.

## 2026.11.18 | 2026-11-18 | Easier vehicle browsing and clearer monitoring information

Finding and inspecting vehicles is more convenient, while administrators gain a clearer view of recent monitoring activity.

### New additions

- Vehicle previews open a closer inspection view, with expandable listing details and time-limited listing labels.
- A creator profile card makes profile information available from the public interface.

### Improvements

- Homepage filters and listing summaries make it easier to focus on vehicles that interest you.
- Monitoring and delivery logs use pages so administrators can review activity without scrolling through one long list.

### Fixes

- Improved logout handling so leaving a signed-in session behaves more consistently.

## 2026.11.17 | 2026-11-17 | A dedicated dashboard and vehicle archive

Everfall Limited Watcher gains a more complete web interface for browsing vehicle history and managing Discord server settings.

### Highlights

- Signed-in members can browse the vehicle history archive, search listings, and inspect vehicle galleries beyond the homepage showcase.
- Server managers have a dedicated dashboard for reviewing their servers and configuring notification channels and roles.

### Improvements

- A shared dark interface brings consistent navigation, cards, forms, and dialogs across public pages and the dashboard.
- Dedicated administrator pages bring server oversight, announcement presentation, monitoring activity, and test tools into one interface.

## 2026.11.16 | 2026-11-16 | Introducing Everfall Limited Watcher

Follow limited vehicle listings from the website and Discord, with vehicle galleries and a preserved record of previously verified listings.

### Highlights

- The homepage showcases limited vehicles with image galleries, while Discord announcements bring listing details into configured server channels.
- Verified listing history is preserved when a store check fails or returns an unrecognized page, avoiding false sell-out changes from an inconclusive response.

### New additions

- Discord sign-in connects server managers to settings for the servers they can manage, with creator administration kept separate.
- Server-specific announcement settings let communities choose how listing information is presented.

### Fixes

- Corrected a Discord sign-in redirect loop so authorized users can reach their dashboard.

<!-- website-releases:end -->
