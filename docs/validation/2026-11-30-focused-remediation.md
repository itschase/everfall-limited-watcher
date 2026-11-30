# Focused source review and remediation — 2026-11-30

Reviewed clean source ref `e746649fc2f4181cf4b013bf6c26daf50447866b` and the resulting patch. This is a bounded source review, not an exhaustive vulnerability audit or production verification. No prior full-audit coverage ledger was used.

## Confirmed source defects and changes

1. **OAuth handoff disclosure and untrusted completion messages.** `handleOAuthCallback` sent a signed credential-bearing handoff to any opener using a wildcard target. A foreign site opening the login flow could receive the user's resulting handoff. `useAuthActions` also accepted completion messages without validating origin or source. Delivery now uses `window.location.origin`; the receiver requires that same origin, its active popup, a nonempty handoff and a supported local destination. Regression cases include separate preview and production origins. Cross-origin preview hosts are deliberately not trusted by an allowlist: the popup and opener must use the same application origin.
2. **Inconsistent browser mutation protection.** Legacy form handlers did not apply the JSON API's browser-origin checks. The API additionally trusted an origin constructed from forwarding headers, and cookie-authenticated maintenance routes accepted GET. A sibling-site form could therefore reach legacy actions with browser cookies. Shared provenance checks now compare against the request URL's origin, reject foreign/sibling origins and sibling requests lacking origin proof, and protect handoff redemption and legacy mutations. Maintenance cookies only authorize same-origin POST. Explicit maintenance secrets and non-browser requests without provenance headers retain their prior contracts. The Node wrapper's proxy trust configuration was not changed or certified.
3. **Production test notifications.** `/api/dashboard/servers/:id/test` checked server management rights, channel permissions and cooldowns but never required a Test environment. It could send a test message to a production server, violating the repository's explicit isolation rule. The environment check now precedes Discord permission calls, cooldown writes and delivery. Existing no-mention payloads remain in place; the dashboard explains the disabled production action.

## Regression coverage and validation

- Added `requestSecurity.test.ts` covering message source/origin/schema checks, hostile provenance and forwarding headers, legacy form rejection, API rejection, and cookie-authenticated maintenance GET/cross-origin POST rejection.
- Extended the existing OAuth integration regression to check exact-origin callback messaging and retain one-time handoff consumption coverage.
- Extended the existing server configuration regression to reject production tests, then explicitly switch to Test and retain channel permission failure, retry and cooldown behavior checks.
- Both legal routes now disclose the authentication controls. Editable policy clauses, OAuth scopes, collected data categories, cookie attributes/lifetime, retention and deletion implementation are unchanged.
- Local execution of tests, typecheck, build and Worker dry run is blocked by the security-audit skill's OS-enforced sandbox requirement: no Docker executable or installed WSL environment is available. Do not treat the new tests as locally passed. The user-required release generator is run to keep the published catalog synchronized. GitHub's existing npm and Bun verification jobs remain unchanged; consult the pushed commit's check results for remote validation.
- `git diff --check` is the local whitespace validation. No live endpoint probes, real OAuth authentication, Discord sends, direct deployments or Cloudflare environment changes were performed.

## Remaining verification boundaries

The deployed popup flow in embedded preview and production needs browser verification after release. The review did not establish dependency vulnerability status, full scraper correctness, database concurrency guarantees, reverse-proxy configuration or complete security coverage. Discord signature verification was inspected but replay handling was not changed; no captured signed requests or production probes were used.

## Second pass: standalone Node wrapper

- The Node wrapper buffered the complete body of every application POST/PUT before authentication with no size limit. An unauthenticated sender could grow the retained buffer by continuing to send data. It now rejects declared or streamed bodies over 26 MiB with HTTP 413 and connection closure, preserving the image API's 25 MiB allowance. Premature stream closure also rejects the pending read.
- Static file serving used `candidate.startsWith(DIST_CLIENT_DIR)`. On Windows, a URL path such as `/C:/app/dist/client-private/secret.txt` can resolve to an absolute path outside `C:\app\dist\client` while satisfying that prefix. Disclosure required an existing readable sibling file and knowledge of its path. The fix uses `path.relative`, rejects parent traversal and absolute relative results, and is tested with both Windows and POSIX path implementations. It does not claim to harden symlinked deployment directories against a local filesystem attacker.
- New stream regressions use tiny in-memory bodies; no large payload, deployed endpoint or real server availability probe is needed. Local test execution retains the sandbox limitation described above. The first remediation commit `5b022ac` passed GitHub's existing npm and Bun jobs, including 93 tests, lint, both builds and the Worker dry run. The second patch has its own commit checks.
- No additional policy change is needed: this pass changes input limits and public-file containment, without changing collected data, cookies, retention or deletion behavior.
