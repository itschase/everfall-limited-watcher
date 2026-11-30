# Release and review handoff — 2026-11-29

## Repository status

The repository's default branch is `master`, not `main`. The completed content and legal work is committed and pushed as `203e570dd7907a01f2a1188cf4759ced3a721196`.

The older local `improve-pages-and-server-customizations` branch and remote `itschase-d1-oauth-state` branch contain patch-equivalent changes already integrated into `master` under different commit IDs (`git cherry` reports `-` for every remaining commit). The remote `itschase-upgraded-train` branch has no commits ahead of `master`. No duplicate merges, branch deletion, or default-branch rename are needed.

## Completed release

- Privacy and Terms use the managed page renderer, with editable legal clauses and explicit review/publication rather than live autosave.
- Default legal documents describe the operator, service behavior, permissions, retention categories, and qualified liability provisions. Exact old defaults migrate while custom wording is preserved.
- Shared footer, member-page introductions, creator visibility, and previously fixed Features copy are editable. Optional copy can remain blank.
- Privacy, Terms, and About reuse the shared presentation query instead of requesting public status solely for fallback content.
- The source changelog and generated member release catalog were included in the implementation commit.

Validation recorded during implementation: 82 application tests and four lockfile tests passed, along with lint, production build, Worker dry run, and frozen-lockfile checks. These are prior implementation results, not newly executed checks for this documentation update.

## Production release record

On November 28, the owner explicitly approved a one-time direct deployment of `203e570` after repository access blocked the connected release systems. That deployment produced Worker version `5aee482d-31dd-488f-9539-f381f635b562`. The deployment-time comparison found the existing variables, secret names, and resource bindings preserved. Privacy, Terms, and editor controls were subsequently inspected in the browser.

This records the observed deployment at that time; it is not a fresh production-state check. The exception does not authorize future direct deployments or environment changes. This documentation update uses GitHub publication only.

## GitHub restriction investigation

All times below are November 28, Eastern Standard Time:

| Time | Evidence |
| --- | --- |
| 3:17:42 PM | Commit `203e570` created. |
| 3:17:52 PM | GitHub run #114 and the connected build were created. |
| 3:17:55 PM | The reviewed security log recorded GitHub staff suspension. |
| 3:17:56 PM | The security log recorded unsuspension, followed by credential revocations. |
| 3:18:09 PM | Both original Actions verification jobs ended as cancelled during checkout; dependency installation and application build steps did not run. |

The release diff from `b29c2d8` to `203e570` changed no workflows, package manifests, lockfiles, or scripts. The later direct Worker deployment followed the initial restriction. The timing associates the restriction with the push/release attempt, but the available evidence does not establish GitHub's reason. The owner confirmed the reviewed sign-ins and Codespaces activity were theirs and subsequently reported the restriction resolved.

The review found no evidence of malicious deployment code in the inspected paths. This is a focused source review, not a certification of the entire codebase or its dependencies. No monitoring behavior was changed in response to the restriction.

## Open work

| Item | Status and next step |
| --- | --- |
| OAuth popup messaging | Addressed in the November 30 source patch: exact application-origin delivery and receiver origin/popup validation, with regression coverage. See [the focused remediation record](2026-11-30-focused-remediation.md) for validation limits. Deployed browser behavior remains unverified. No live exploitation was attempted. |
| Monitoring and dependency hardening | Challenge handling, the legacy hosted monitoring schedule, and dependency/action pinning were reviewed as follow-up candidates. No causal link to the account flag was established and no changes were made. |
| D1 efficiency | Only the redundant legal/About status reads were removed. Query budgets, bounded catalog queries, guild batching, cache freshness, and cleanup/write amplification remain planned in [the D1 review](../../design-plans/2026-11-28-d1-efficiency-review.md). No measured production savings are claimed. |
| Broader content control | Durable legal drafts, revision history, conflict handling, and remaining editor coverage remain planned in [the content roadmap](../../design-plans/2026-11-28-content-control-and-legal-roadmap.md). A suitable private privacy-request channel remains an operator decision; the GitHub no-reply address is not an inbox. |
| Server Manager improvements | The broader ten-item plan remains in [the Server Manager roadmap](../../design-plans/2026-11-28-server-manager-roadmap.md); planned items must not be described as shipped. |

No runtime source, OAuth scopes, collection, cookies, retention, deletion behavior, production configuration, or Discord messages are changed by this handoff report.
