# Everfall Limited Watcher: 10 improvement proposals

Prepared 2026-11-28 against commit `6ae71ac`.

Status: proposed roadmap; implementation has not started. Scope is the member Server Manager at `/dashboard` and its connected settings, preview, and widget flows. This is a source-based planning review, not a rendered usability audit. Items below are enhancements unless explicitly identified as a source-confirmed design violation. Validate layouts in a browser before committing to visual changes.

## Design language and constraints

- Authority: root `AGENTS.md`, `src/web/components/layout/AppShell.tsx`, shared UI primitives, and the current dashboard implementation.
- Preserve the neutral Zinc palette, full product name, Lucide icons, semantic status colors, footer-only legal links, and current operator/admin authorization boundaries.
- Reuse `AppShell`, `SummaryGrid`, `SummaryMetric`, `QueryState`, `ConfirmOperation`, existing Radix primitives, and existing Discord preview builders where applicable. Website `VehicleCard` is not the Discord announcement renderer.
- Explicit exceptions: none documented.
- No new dependencies are anticipated. No application source, deployment configuration, or release catalog is changed by this roadmap.

## 1. Guided setup with a clear next action

Priority: P1. Relative effort: M. Depends on: 2.

Evidence: `DashboardPage.tsx` presents installation, channel selection, roles, previews, and widget deployment through separate cards/tabs, followed by a Quick Setup note. These are existing capabilities to connect, not features to rebuild.

Plan: Add a per-server checklist: add bot, choose a writable notification channel, optionally choose roles, review settings, save. Offer widget deployment as an optional follow-up. Derive completion from server-returned installation/configuration/permission data. Give each incomplete step one action that opens the relevant existing control.

Owners/reuse: `src/web/features/dashboard/DashboardPage.tsx`; existing buttons, cards, badges, server status fields, and settings panel.

Acceptance: A first-time operator can reach saved configuration without using a slash command. Zero roles and zero widgets are valid completion states. Saving never sends a message; completion never depends on sending a test.

## 2. Server health and an actionable attention queue

Priority: P1. Relative effort: M. Depends on: none.

Evidence: Dashboard counts cover configured, setup-required, and uninstalled servers. The API also exposes `offline`, `statusReason`, channel remediation, widget sync results, and automation failures, some of which are only visible in expanded panels. Current API ordering already prioritizes setup-required servers.

Plan: Extend the existing summary/filter model with a Needs Attention view covering offline servers, broken channel configuration, failed widget syncs, and automation failures. Show the reason and a contextual action in each server row. Keep configuration readiness distinct from confirmed delivery and store freshness.

Owners/reuse: `DashboardPage.tsx`, `src/web/lib/api.ts`, `DashboardSummary.tsx`; use existing API fields before proposing new ones.

Acceptance: Every attention count resolves to the matching rows without double-counting servers. An active configuration with a failed automation remains visibly actionable. Healthy configuration is never described as proof of recent message delivery.

## 3. Protect drafts and make saving predictable

Priority: P1. Relative effort: M. Depends on: none.

Evidence: Channel/role draft state lives in `ServerConfigPanel`; switching expanded servers unmounts that panel. Customizations maintain their own draft and saved snapshots. Save controls are currently located after the form.

Plan: Coordinate dirty state for channel/roles and customizations. Add a contextual Save/Discard bar and a leave-with-unsaved-changes dialog for collapse, server switching, filtering away the edited server, and navigation. Preserve drafts during background refetches; show a conflict notice when server data changes rather than silently replacing an edited draft. Keep separate save operations where endpoints differ.

Owners/reuse: `DashboardPage.tsx`, `ServerCustomizationsPanel.tsx`, existing `Dialog` and button primitives; inspect TanStack Router's installed blocker API before implementing navigation guards.

Acceptance: Unsaved changes survive a cancelled navigation and failed save. Discard restores the latest accepted saved state. Successful saves clear only their own draft. The bar remains usable above mobile browser controls and does not cover the final form fields.

## 4. Permission repair beside the affected control

Priority: P1. Relative effort: M. Depends on: none.

Evidence: Channel permission badges, remediation text, a Permissions invite link, and automation permission checks already exist across dashboard/settings/customizations.

Plan: Present each blocked action as a compact repair panel: affected channel or automation, required permission, Discord location to change it, and Recheck Permissions. Use the existing channel refresh and automation-check operations. Distinguish missing access from a Discord request failure and from an unknown permission state.

Owners/reuse: `DashboardPage.tsx`, `ServerCustomizationsPanel.tsx`, `ApiError` remediation fields, shared cards/buttons.

Acceptance: Operators can identify the affected target and rerun the relevant check without leaving the server context. Unknown permissions never appear confirmed. Server-side authorization and permission enforcement remain authoritative.

## 5. A focused mobile management workspace

Priority: P2. Relative effort: M. Depends on: 3, 7.

Evidence: The page combines server cards, nested settings tabs, channel/role scroll lists, previews, and long dialogs. Existing responsive classes and wrapping tabs already provide a baseline; overflow or usability problems have not been visually verified.

Plan: Refine the expanded server into a clearly bounded workspace with its name, section navigation, and actions kept together. On narrow screens, keep one primary editing column, place previews after controls, and give dialogs a stable action area. Retain the existing shell and mobile sidebar.

Owners/reuse: `DashboardPage.tsx`, `PresentationGuide.tsx`, `AppShell.tsx`, `ResponsivePreview.tsx`, shared tabs/dialogs.

Acceptance: At 360, 390, 768, and 1440 CSS pixels, long names, permission errors, and large role/channel lists remain readable without page-level horizontal scrolling. Keyboard focus remains visible, and opening/closing dialogs returns focus predictably. Adjust shared primitives only if all their consumers are checked.

## 6. One consistent Discord preview workspace

Priority: P2. Relative effort: M. Depends on: 7.

Evidence: `PresentationGuide.tsx` already has vehicle selection, in-stock/sold-out announcement examples, annotations, and widget previews. Widget deployment also includes a preview. Reuse these paths rather than introducing a second renderer.

Plan: Give announcement and widget previews a consistent header, example selector, compact/expanded width controls, and an explicit published-versus-draft label wherever draft previewing is supported. Keep the saved template, selected example, and illustrative stock state visible. Place extended explanation behind an expandable help section.

Owners/reuse: `PresentationGuide.tsx`, `DashboardPage.tsx`, `DiscordMessagePreview.tsx`, `ResponsivePreview.tsx`, existing announcement/widget payload builders.

Acceptance: The preview matches its payload for long text, empty catalog, missing images, and both stock states. Selecting an example or width sends no Discord message and changes no listing state. Do not claim a role-mention or draft-template preview unless the builder actually represents it.

## 7. Navigation that preserves server context

Priority: P2. Relative effort: M. Depends on: none.

Evidence: Server expansion, search, filter, and settings tab are component-local state. Dashboard routing currently lacks the history page's normalized search pattern.

Plan: Represent server ID, section, list filter, and search in validated route search parameters. Restore them on refresh and browser Back. Provide a Copy Link action for a selected server section. Apply the draft guard from item 3 before destructive context changes.

Owners/reuse: `src/web/router.tsx`, `DashboardPage.tsx`; follow the existing history-search normalization approach and TanStack Router conventions.

Acceptance: A copied link opens the selected section only for an authorized operator. Invalid or inaccessible server IDs return to a useful list state without exposing server details. URLs contain no role selections, credentials, or unsaved configuration.

## 8. Plain-language automation controls

Priority: P2. Relative effort: M. Depends on: 3, 4.

Evidence: `ServerCustomizationsPanel.tsx` contains five options, a readiness check, saved automation timestamps, tracked event state, and targeted retries.

Plan: Group controls into Listing announcements, Listing events, and Live widgets. Explain prerequisites next to dependent settings, show a concise summary of what saving changes, and distinguish enabled configuration from successful execution. Keep existing per-task retry controls adjacent to their failure details.

Owners/reuse: `ServerCustomizationsPanel.tsx`, shared switches/cards/buttons, existing normalization and readiness check. Derive prerequisites from actual server behavior before presenting an option as blocked.

Acceptance: Operators understand when each enabled option takes effect and what it requires. Incompatible drafts receive actionable validation; unknown readiness is never treated as success. Save does not create events, post messages, or run automation immediately.

## 9. Widget fleet management within each server

Priority: P3. Relative effort: M. Depends on: 2, 4.

Evidence: `ServerWidgetsSection` already supports deploy, refresh, move, remove, last-sync information, and error reporting for individual deployments.

Plan: Add local filters for failed/healthy deployments and channel search, a concise widget summary, and consistent row actions. Keep channel, last successful sync, current sync result, and Discord jump link together when available. Expand remediation inline instead of relying on a toast alone. Start with individual actions rather than adding bulk Discord mutations.

Owners/reuse: `DashboardPage.tsx`, `WidgetDeployment` fields, existing dialogs and action controls.

Acceptance: A server with 20 deployments remains scannable. Refresh/move/remove pending states affect the correct widget; failures remain visible after a toast disappears. Every move/remove confirmation names its target, and no list filter triggers a mutation.

## 10. Trustworthy refresh, empty, and failure states

Priority: P1. Relative effort: M. Depends on: none.

Evidence: Dashboard has skeletons, a raw-message error card, two list-empty cases, and refresh logic whose catch starts Discord login. Channel and role searches share empty copy with genuinely unavailable results. A fresh-server request is issued outside the query's fetching lifecycle.

Plan: Track the explicit refresh request's pending state and prevent duplicate refreshes. Keep last-known results visible with an honest stale/error notice when refreshing fails. Reauthenticate only for recognized session/authorization conditions. Separate no managed servers, no filter matches, no channel/role search matches, missing access, and temporary service failures, each with a relevant recovery action. Use icons for setup/install/offline badges: existing `ServerStatusIndicator` renders dots for those states despite AGENTS.md reserving dots for the listed live operational/stock states.

Owners/reuse: `DashboardPage.tsx`, `QueryState.tsx`, `Skeleton`, Lucide icons, typed `ApiError`; verify actual HTTP error codes before classifying login recovery.

Acceptance: A transient refresh failure preserves the visible list and does not initiate an OAuth loop. A filtered empty list offers Clear Filters. An unmatched role query says no matches rather than claiming Discord returned no roles. Setup/install/offline labels use icons; Active can retain its permitted live-state dot. Retry preserves draft edits under item 3.

## Recommended delivery sequence

1. Reliability and state clarity: 10, 3, 2, 4.
2. Setup and navigation: 1, 7.
3. Workspace refinement: 5, 6, 8.
4. Larger-server management: 9.

Before implementation, visually inspect the existing authenticated dashboard at the supported sizes and revise proposals where rendered evidence contradicts source-based assumptions. Use fixtures for zero/one/many servers, offline and partial failures, long content, and absent permission results. Do not send live Discord messages as part of visual verification.

For each implemented slice, run `npm run lint`, `npm test`, `bun run build`, and `npm run check:worker`; add focused behavioral coverage for draft protection, route normalization, status aggregation, refresh classification, and mutation boundaries where changed. Run the repository's dependency checks if dependencies change. Inspect rendered desktop/mobile states, keyboard operation, and reduced motion once changes are ready.

Record engineering changes in `CHANGELOG.md`; add unique member-facing release entries for user-visible slices and regenerate with `npm run changelog:generate`. If a slice changes collected data, OAuth scopes, cookies, retention, third-party services, or deletion behavior, review and update both legal pages in that same change. This roadmap requires no new persistence or telemetry. Preserve listing history and test-environment isolation throughout.
