# Monitoring timing and Discord activity — November 29, 2026

## Operator controls

Open **Pages → Shared content → Store check timing** to set the expected interval in whole minutes (1–1,440). Leave the field or press Enter to commit the value; the existing page autosave then persists it. Invalid or empty values display a field error and do not replace the saved setting. The owner chose to set the new interval later, so this release does not invent a replacement value or write production editorial settings.

This setting feeds public timing APIs, website/preview labels, Discord help and template interval values, and the next-check countdown. It does not reschedule the independently managed external checker, Worker cron, legacy workflow, or Node timer, and it does not lower storefront fetch cooldowns. Align the external trigger separately. A countdown is an expectation, not a promise that a check will run at that instant.

Open **Bot Control → Rich Presence & Status Card** and select **Last checked time (Eastern)**. It sets Activity name to `Last Checked: {last_checked_at}`. The clock uses the latest recorded check rather than the current time or most recent successful verification. Activity state remains independently editable.

Choose Eastern Time (automatically EST/EDT), fixed EST without daylight saving, or UTC. Clock controls support 12/24-hour format and optional seconds. Variables can be inserted into Activity name, Activity state, or status-card fields. Explicit `{last_checked_et}` and `{last_checked_utc}` variables ignore the selected time zone. `{last_success_at}` remains available to distinguish an attempt from a verified result. Status cards also offer a last-check clock-time field.

## Runtime behavior and boundaries

All existing monitor-result writers converge on `setMonitorStatus`, which saves the result before requesting a refresh over the private Rich Presence Durable Object binding. This covers accepted external scans, including Scrapling, and recorded manual/direct checks. A request rejected before recording a result, or a throttled operation which does not actually check the store, does not fabricate a new check time.

The updater reads current monitor/presentation records and a bounded newest-listing query directly from D1, rather than fetching edge-cached public endpoints. It uses stored listing summary counts where available. Failed status refreshes leave the stored check intact, with periodic refresh available for recovery. No new OAuth scopes, external services, personal/server data categories, cookies, retention rules, or deletion behavior are introduced; both managed legal pages were reviewed and existing disclosures remain applicable.

Identical activities are deduplicated. Concurrent sync requests request another read of the newest state instead of dropping the final check. Changed activities are spaced at least five seconds apart; deferred changes are picked up by an alarm. The regular minute refresh still advances relative text. No live Discord test messages or production configuration saves are needed for local validation.

## Validation

- Regression coverage checks shared cadence persistence, unrelated-page saves, invalid input rejection, administrator authorization, public API values, and rendered homepage labels.
- Clock cases cover winter EST, summer EDT, fixed EST, UTC, optional seconds, 24-hour format, missing checks, and invalid settings.
- Mock Gateway coverage records Scrapling and failed manual checks, verifies activity refresh and burst deferral, and forbids public HTTP snapshot fetches. A separate test confirms updater failure cannot discard a recorded check.
- Local browser fixture uses in-memory D1, a synthetic owner, and a fake Gateway. Shared interval 7 persisted through the real API and reload; input 0 displayed an error. The Last Checked preset rendered a real fixture check time with EST and optional seconds, and its configuration persisted through the real API. No real Discord credentials or production data were used.
- At 393px mobile width the controls had no horizontal document overflow. The temporary verification tab and fixture server were closed afterward.
- Final application suite: 85 tests passed, plus four lockfile tests (89 total). The production build with pinned Bun 1.4.4, lint, and Worker deployment dry run also passed. No dependency changes are included.

The two preceding commits were rewritten with the owner's explicit approval to correct their Git author/committer identity. Corrected commits: `75c118b` (handoff) and `5c3019c` (build notifier); their file contents match the previous versions. Future commits use the repository-local `itschase` no-reply identity.
