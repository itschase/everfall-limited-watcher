# Cloudflare build notifications

This queue-only Worker sends Everfall Limited Watcher build statuses to the operator's Discord webhook. It follows the existing EmoteDepot notifier pattern but uses separate resources and a separate secret. It does not expose an HTTP receiver or change the application Worker.

## Provisioned resources

| Resource | Name / identifier |
| --- | --- |
| Worker | `everfall-build-notifier` |
| Queue | `everfall-build-alerts` / `6b5b761b2de04fe29311d72ee91be7ea` |
| Consumer | `1195b14b87464045b36d72ff2ce99e0e` |
| Subscription | `everfall-build-statuses-to-discord` / `fa12c099c6cc42eca8dd5f61dcd0eac7` |
| Source Worker | `everfall-limited-watcher` |
| Secret binding | `DEPLOY_DISCORD_WEBHOOK` |

The enabled subscription uses source `workersBuilds.worker` and events `build.started`, `build.succeeded`, `build.failed`, and `build.canceled`. The consumer uses batch size 1, maximum concurrency 1, five retries, a one-second batch wait, and a 30-second default retry delay. Queue retention is 24 hours.

These are **Cloudflare Builds events**, including the configured build/deploy command outcome. A successful build event does not independently prove application health or that a preview version received production traffic. Direct CLI deployments, manual traffic promotions, and GitHub-only workflows do not necessarily produce these events. No polling or recurring API calls are added. See [Cloudflare's build event documentation](https://developers.cloudflare.com/workers/ci-cd/builds/event-subscriptions/) and [event schemas](https://developers.cloudflare.com/queues/event-subscriptions/events-schemas/).

## Security and delivery

- Store the Discord URL only as a Worker secret; never put it in this repository or a build environment variable. Replace that secret on this notifier when rotating the destination.
- The consumer accepts only the configured account, source Worker, and four supported event types. It sends project, branch, shortened commit, build ID, timestamp, and the Cloudflare build-history link. It does not forward author emails, raw errors, build logs, commands, or environment values.
- All Discord messages suppress mentions. Synthetic verification messages explicitly say that they are tests and that the application was not deployed.
- Outbound requests allow only the Discord webhook URL format, reject redirects, and time out after 12 seconds. Rate limits and server/network errors receive bounded retries. Permanent HTTP rejections are logged and acknowledged; inspect logs after rotating/deleting a webhook.
- Queue delivery and retries can produce duplicate Discord messages after an ambiguous successful send; this consumer does not claim exactly-once delivery. Build IDs identify related notices.
- Structured application logs contain only event codes, build IDs, HTTP status, phase, and Discord receipt IDs. Exception objects and webhook URLs are never logged. Distributed traces remain disabled because the destination URL contains a credential in its path; invocation and application logs are enabled.

## Reprovisioning / updates

Use the authenticated Cloudflare API or dashboard; no additional package installation is needed. Upload `worker.mjs` as an ES module with `main_module: "worker.mjs"`, compatibility date `2026-11-29`, and logs enabled. Preserve the existing `DEPLOY_DISCORD_WEBHOOK` secret binding during code updates. This notifier needs no D1, KV, R2, application secrets, cron trigger, or public route.

Create the queue, attach this Worker as its consumer, and then create the source-filtered event subscription. Do not create duplicates when the named resources already exist. The resource names and IDs above were verified on November 29, 2026.

Run the focused offline checks with:

```powershell
node --test infra/deployment-notifier/worker.test.mjs
```

For an end-to-end delivery check, enqueue one synthetic supported event with `payload.notifierVerification: "synthetic"`. Confirm a `build_notice_delivered` log and Discord receipt. This tests the queue/consumer/webhook path without deploying the application; a real subsequent build verifies the source subscription path.

Verification on November 29: all three offline tests passed. The deployed queue consumer delivered the synthetic `notifier-verification-2026-11-29` event, logging Discord receipt `1576651731033526283` with queue invocation outcome `ok`. Deployed notifier version: `c4fdc79d-95d8-4a9c-ac21-b1d9c98b9f72`. No real application deployment was represented by this test.

## Privacy review

Both legal page components and their managed-document behavior were reviewed. This operational notifier introduces no user/server data collection, OAuth changes, cookies, application deletion behavior, or application retention changes. It uses the existing Cloudflare and Discord services for deployment metadata; published policy wording and owner-authored legal clauses are unchanged. Queue retention above applies to these build events, not application user data.
