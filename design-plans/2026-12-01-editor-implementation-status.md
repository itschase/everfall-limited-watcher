# Website editor implementation status

December 1, 2026. Implementation branch: `feat/pages-control`, based on `ecd58aa`.

This is the first implementation of the [editorial audit](2026-12-01-pages-editor-audit-and-expansion.md). It delivers the publication foundation and substantial editor controls. It does not mark the entire multi-stage roadmap complete.

## Implemented

- Private autosaved page/hero drafts in independent storage; whole-site explicit publication, field-change review, optimistic concurrency, verified immutable revisions, 30-entry restoration history and rollback.
- Public presentation reads independent of D1 after initialization; an identified snapshot of the existing public site's revision 180 as the packaged fallback; a loading boundary instead of a factory-default flash; retention of a newer already-loaded revision when an older fallback arrives.
- Monitoring card/state text, display fields, layout, time zone and clock format. Fixed state detection remains operational; only presentation is edited. Expected interval continues to describe the separately managed checker.
- Supported insertable modules: text/button, store status, check cadence, public listing counts and latest public drops. Additional modules can be placed at the beginning, between named built-ins, or at the end of Home, Features and About. They share cached data requests.
- Navigation link labels/icons/order/groups/audiences/placements; public header/footer, account rows, internal sidebar destinations and command search consume the configuration. Privacy/Terms remain footer links; logout and an administrator search recovery destination remain available. Route/API authorization is unchanged.
- Bounded website width, spacing, text scale, radius, header position, navigation style and account profile presentation controls.
- Up to 20 additional public informational pages under `/pages/:slug`, with supported modules, visibility and navigation placement. Disabled custom-page bodies are omitted from public presentation responses.
- Full-shell page/settings previews and custom-page draft previews; previews suppress navigation/logout side effects. Editable route-injected legal notices now share public and preview composition.
- Draft JSON export/import, website publication summary in Admin Overview, active/draft/fallback information, and visible retry for pending synchronization of shared service settings.
- Existing announcement/widget saves update their public previews without publishing page drafts. Historical listing/delivery behavior and test-server restrictions remain under their existing owners.
- Privacy/Terms copy for website revision storage and fallback behavior, engineering/member changelogs and regenerated release catalog.

## Coverage still to expand

| Track | Remaining work |
| --- | --- |
| Complete content ownership | Inventory and expose every internal operational/admin form label, detail-modal label, SEO field, authentication/error notice and remaining feature-specific copy. This implementation is not a claim that every string is editable. |
| Module composition | A single registered section-instance model and outline inspector for all built-ins; independently ordered individual telemetry fields; creator-contact and every special Features preview as movable module types. Current built-in toggles/order and additional-module placement remain compatible. |
| Editor simplification | Further decompose the large legacy form into one module inspector rather than stacking all existing controls. New settings/state controls already use compact groups and short labels. |
| Dashboard history | Durable time-bucket aggregates, period comparisons, delivery/monitoring trend charts and configurable overview metrics. Existing operational reports remain available; no visitor tracking was added. |
| Resource reporting | Provider-backed quota/query evidence, fallback-use/error counters and measured read-cost attribution. No fabricated quota estimates or zeroes for unavailable metrics. |
| Operational recovery | Live storage/cold-region outage rehearsal, full browser interaction checks, revocation of obsolete sensitive content in older revisions, and an automated way to refresh the deployment's packaged fallback. |

## Guarantees and limits

Publication state and activation are one conditional object write, so drafts and active content cannot diverge through a half-activated pointer. Immutable revision verification precedes activation. Ambiguous activation responses are reconciled when possible; otherwise the editor asks for a reload and does not falsely assert that nothing changed.

The independent website publication is authoritative for delivery. Synchronization to existing shared service configuration can fail during D1 interruption; the website remains published, the previous operational values remain in force, and the editor exposes a retry. This separation does not reschedule the external checker or send a new announcement.

The packaged fallback is the captured approved publication, not an automatically updated copy of every later edit. If both independent publication storage and D1 fail, a cold visitor can see that older approved content. Existing tabs retain a newer loaded publication. A total provider/network failure cannot guarantee the latest content or live service availability.

The revision list retains the most recent 30 publication entries. Evicted revision objects are deleted on a best-effort basis; interrupted publication/template updates can leave orphan objects for operator cleanup. No new actor identity or visitor analytics records are collected by this feature. Published configuration is public content; hidden built-in copy is not an authorization boundary. Custom pages in this implementation are public informational pages, not private member documents.

## Verification

See [validation evidence](../docs/validation/2026-12-01-website-editor.md). The original checkout's existing work was preserved by implementing in a separate Git worktree. No production editor save, database migration, Discord message or deployment was performed during implementation.
