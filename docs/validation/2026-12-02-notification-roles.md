# Personal listing notification roles

## Authorized behavior

- Snapshot the servers present for the one-time rollout. Automatically enable only servers with no configured mention role; preserve existing mention-role servers. Servers added later default to off.
- When enabled without a mention role, create a permission-free silver (`#C0C0C0`) role named **EF Limited**. Reuse the recorded managed role after disabling and re-enabling.
- Manual enablement may reuse existing selected mention roles without creating any role. The bot must have Manage Roles; every self-service target must be assignable, below the bot's highest role, and free of server permissions. Recheck those conditions on member changes.
- Put **Toggle Notification Ping (for me)** in a separate action row below each listing. Apply membership changes only to the member who clicks. Return an ephemeral confirmation; do not post a public channel confirmation or ping a role.
- Allow a separate, explicitly confirmed restyle of existing selected roles to **EF Limited**, silver. Preview the current role names and colors, reject stale confirmation or invalid hierarchy, and preserve permissions and membership.
- Disabling preserves roles and members. Changing mention selections requires explicit re-enablement of member toggles. Settings changes edit only the button row on tracked listings, preserving content, galleries and check timestamps.
- Listing refreshes retain configured role mentions visibly. The tracked-message repair also restores missing role-only mention headers or legacy mention content without changing the listing body, gallery or check time; existing custom-role servers receive this repair during the one-time rollout. Edits suppress mention parsing and allowed roles, so visible mention repair does not repeat notification pings.

## Product placement and policy review

- Creator controls: **Admin → Connected Discord Servers → server details**.
- Operator controls: the server's **Settings** tab in the dashboard. Save changed channel/role selections before using the notification-role control.
- Styling is a separate action with a confirmation dialog; it does not enable member toggles.
- Privacy and Terms disclose role-membership processing, managed role settings, the fixed rollout cohort, creation-recovery records, bounded interaction receipts, private confirmations and disable behavior. New supplemental notices carry their own effective date and also render for older published policies. Existing owner-authored clauses remain intact; notification notice fields are editable in Pages.

## Verification recorded before deployment

- The parent reported all 130 tests passing after integration and verified the notification control and confirmation dialog at a 375-pixel mobile viewport.
- Focused notification-role tests cover rollout eligibility, future-server defaults, existing-role reuse, hierarchy and permission checks, confirmed styling, creation recovery, duplicate interaction handling, private responses, separate-row payloads, button-only edits, visible mention preservation/repair without repeated pings, and administrative authorization.
- Focused legal and release checks passed with `npx tsx --test src/shared/__tests__/legalContent.test.ts src/shared/__tests__/releaseNotes.test.ts` after regenerating release notes. Coverage includes older published-policy fallback and editable notice round-trip without replacing authored clauses.
- `npm run changelog:generate` produced the member release catalog from website release `2026.12.02.4`; the generated catalog was not edited directly. The focused documentation diff check passed.
- Final lint/type checks, the production build and Worker dry-run packaging passed after integration. The new notification-role binding is present in the packaged Worker. GitHub checks and the connected production deployment are verified separately after the push.

## Validation limits

Discord REST and signed interaction fixtures verify the behavior without mutating live server roles or sending test messages. Real member clicks, role hierarchy changes in a live Discord server, and the production one-time rollout have not been exercised by those fixtures. Deployment/build verification is distinct from confirming a live member's successful subscription.

## Deployment follow-up

- The initial production build and both GitHub verification jobs passed. Production configuration checks confirmed the six pre-existing mention-role selections were preserved and the one-time setup began creating roles only for roleless servers.
- Corrected equal-position role ordering using Discord's snowflake tie-break. Added regression coverage for future invites requesting Manage Roles without Administrator. Existing installation permissions are never upgraded automatically.
- The final integrated suite passed all 133 tests, followed by lint/type checks, the production build and Worker packaging. A server without Manage Roles remains pending until its owner grants permission or re-authorizes the installation.
