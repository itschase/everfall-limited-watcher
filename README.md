<p align="center"><img src="docs/media/presence-mark.png" width="72" height="72" alt=""></p>

<h1 align="center">EF Limited</h1>

<p align="center"><strong>Follow limited vehicle drops. Keep the history.</strong></p>

<p align="center">
  <a href="https://everfall-limited-watcher.itschase.workers.dev/">Live site</a> ·
  <a href="https://everfall-limited-watcher.itschase.workers.dev/features">Features</a> ·
  <a href="https://everfall-limited-watcher.itschase.workers.dev/history">Drop History</a> ·
  <a href="https://github.com/itschase/ef-limited/releases">Windows downloads</a> ·
  <a href="CHANGELOG.md">Changelog</a>
</p>

EF Limited monitors the [Everfall Community](https://everfallcommunity.com/) Limited Cars store. It turns verified stock changes into Discord alerts, a searchable archive, and optional Windows presence. A listing stays in the archive after it sells out, including the details and photos recorded at release.

> **Independent community project.** Maintained by [itschase](https://github.com/itschase), not affiliated with [Everfall](https://everfallcommunity.com/) or Tebex. EF Limited does not sell vehicles, reserve stock, or process checkout.

## On this page

[Quick start](#start-here) · [How stock and badges work](#from-the-store-to-the-archive) · [Discord](#discord-setup) · [Windows](#ef-limited-presence-for-windows) · [Design and admin](#website-design-and-admin-tools) · [Self-hosting](#set-up-your-own-environment) · [Technical workflows](#advanced-workflows-and-implementation) · [Development](#develop-and-deploy)

## Start here

**Players:** See the latest drops on the site, or sign in to browse the history. **Discord server managers:** install the bot and choose a channel. **Operators:** deploy a test copy before connecting a live Discord server or store runner.

| Goal | Where to start |
| --- | --- |
| See the latest releases | Open the home page. It shows the three most recent vehicles; **View All Vehicles** opens the archive. |
| Find a past drop or its original photos | Sign in with Discord and open **Drop History**. Search, filter by availability, or share a vehicle's permanent `/history/{packageId}` link. |
| Receive new-drop alerts | Install the bot, choose an announcement channel, and optionally configure mention roles. |
| Keep one Discord message up to date | Preview and deploy a **Live Status** widget. It is separate from individual drop announcements. |
| Show drops on your own Discord profile | Install [EF Limited Presence for Windows](desktop/windows/README.md) and open Discord Desktop. |
| Customize the web site or Discord output | Use the master administrator's Pages, Embeds, Images, and Bot Control tools. |

---

## From the store to the archive

1. **Verify the storefront.** A monitoring run checks the Limited Cars category and resolves listing details where available. The scheduled Python/Scrapling runner sends results to the Worker. The Worker-minute trigger handles background work, not storefront scraping.
2. **Normalize what the store actually says.** The package ID identifies a vehicle even if its title changes. Structured price data and the full listing body take precedence where available. Listing copy is reduced to a readable summary, while delivery notes and trading restrictions are shown separately. The parser does not guess a price from unrelated numbers or infer a feature just because a marketing phrase resembles it.
3. **Record a verified change.** A new verified package becomes a new listing. A verified checkout/availability change can move an existing listing to Sold Out. A blocked, partial, or otherwise inconclusive scan is not evidence of a sellout; the last confirmed status and check time are preserved.
4. **Archive and deliver.** Photos are archived separately from listing metadata. Eligible servers receive new-drop announcements; later verified scans edit tracked messages and widgets in place instead of creating another alert. Failed deliveries and uncertain stock observations are handled separately.
5. **Keep the history.** Sold-out entries remain browsable. The active store link can give way to the permanent archive record; the last recorded price is history, not a checkout quote.

### How descriptions and badges are normalized

Automatic badges come from source evidence, not from the package name or a generic list of selling points. The leading badge order is **Quantity Limited → Custom Sound → Customizations → Livery Options**, when each applies. Quantity Limited has its own prominent style. Counts carry their qualifiers (for example, **45+ Customizations**); the app does not substitute one model's livery count for another's. A negated feature, ambiguous count, or missing price should not turn into a positive claim.

For example, **Monalisa** and **LSR** can both show Quantity Limited, Custom Sound, and 45+ Customizations, while showing **6 Livery Options** and **5 Livery Options** respectively. The short description remains separate from instructions about garage delivery or trading. Admin metadata overrides take priority over automatic extraction. A later scrape that omits a confirmed price does not erase it.

Signed-in members can see explicit recorded prices on in-stock cards and, where recorded, in archived vehicle details. Anonymous/shared responses omit structured prices; sold-out summary cards do not advertise them. A blank price means no verified price is available.

### What counts as a new release?

The same store package may be renamed, repriced, or edited. As long as its package ID stays the same, it remains the same archived listing. **First detected** records when EF Limited saw it; it is not a guarantee of the exact time the store published it. **Last verified** is the last successful evidence, not a promise that checkout stock is unchanged right now.

> [!NOTE]
> An unavailable check and a verified empty category are different outcomes. Only verified evidence moves recorded stock forward.

### What happens in common situations?

| Situation | Expected behavior |
| --- | --- |
| Two or three cars arrive in a single verified check | Each vehicle retains its own page and announcement. The release artwork can represent up to three vehicles from that batch. |
| One of several active cars sells out | Its tracked announcement changes to Sold Out without pinging roles again. The live widget reflects the remaining stock; Windows presence reduces its count. |
| The last active vehicle sells out | The archive stays available. The live widget shows no active stock, and personal presence can switch to its separate sold-out layout for the configured duration. |
| The store is blocked or times out | Preserve last verified stock and don't send false sold-out edits. A stale monitoring indicator is not a new stock result. |
| A Discord message was deleted or the bot lost permission | Check the dashboard and destination permissions before redeploying. Retrying a tracked automation is not a new release or a new store scrape. |
| A new photo should appear on widgets but not reorder the gallery | Choose **Set Widget**, then refresh the tracked messages that should use it. Primary and gallery order remain independent. |

---

## Discord setup

1. Use **Add to Discord** and authorize the bot for the target server.
2. Sign in to the website with **Manage Server** or **Administrator** access. In **Dashboard → Channel & Roles**, choose the announcement channel and optional mention roles.
3. Under **Widgets**, preview and explicitly deploy a live status widget. You can preview, refresh, move, or remove a tracked deployment.
4. Under **Customizations**, optionally enable listing pins, widget pins, sticky placement, or Discord events. Saving settings does not send announcements, move widgets, or create events; enabled automation runs against verified state. Check permissions without sending anything.

The [guild invite](src/shared/discordInstall.ts) requests guild-install permissions for the complete feature set, including roles, events, threads and pins. What the bot can actually do depends on the destination channel, per-channel overrides, and role hierarchy. You do not need to grant Administrator to test a normal alert.

| Feature | Additional access to check |
| --- | --- |
| Text, artwork, and links in an announcement | View Channel, Send Messages, Embed Links; Attach Files for uploads. |
| Updating or moving a live widget | Read Message History and ability to post in the destination; thread permissions when applicable. |
| Listing and widget pins | Pin Messages; the destination must support pinning. |
| Active-listing events | Create Events or Manage Events, depending on the action. |
| Member role toggling | Manage Roles and the bot's highest role above the selected role. Mentioning an existing role is a separate permission. |

Pick **Use existing mention roles** to name roles your server already owns, or **Create and manage EF Limited** for a watcher-managed role. Existing roles can still be mention targets where Discord permits them even if the bot cannot assign them. Member toggles should only be exposed for roles the bot can actually manage. Start without role pings when testing. Optional pins, sticky mode, and event automation start disabled. Sticky placement checks during monitoring and has a 15-minute movement cooldown; it is not an instant message listener.

| Command | What it does |
| --- | --- |
| `/setup <#channel>` | Select the notification channel. |
| `/widget` | Preview and confirm a live status widget privately. |
| `/add-role <@role>` / `/remove-role <@role>` | Change alert mention roles. |
| `/check` | Request a store check, subject to safeguards. |
| `/help` | Show configuration and available controls. |

### Templates, widgets, and artwork

Edit **In Stock**, **Sold Out**, and **Live Status** independently. Use the previews to check text, conditional sections, variables, colors, emoji, buttons, and gallery choice before saving. Announcement templates use Discord Components V2. Use **Update Deployed Messages** when you want saved design changes reflected on existing tracked messages now; it is an in-place, separately initiated action, not another announcement. Refreshed announcement footers show the edit date and time rather than an “Embed Refreshed” label.

| Gallery mode | What gets shown |
| --- | --- |
| **All Gallery Images** | The listing's archived gallery, within Discord's image limits. A live widget uses the featured listing's gallery. |
| **Primary Image** | The actual primary archive slot (slot 0), not another slot re-labelled as primary. |
| **Widget Slot** | One widget image. **Set Widget** makes an independent selection; the dedicated 960×540 rendition uses a centered **40% zoom** and leaves the original and gallery order untouched. |
| **Custom Slot Only** | The explicitly selected archive slot. |
| **Generated Banner** | The composed artwork for a release batch, not an alias for the widget photo. |
| **Text Only (No Images)** | No gallery image. |

A gallery mode can be set separately for in-stock, sold-out, and live status templates. Sold-out output defaults to a single widget image rather than repeating the whole gallery; All Gallery Images is still an explicit choice. Administrators can choose which incoming media slot becomes the default Widget Slot for future listings without changing the Primary Image setting.

Discord event covers and the optional bot profile banner use the release artwork renderer. A simultaneous verified batch can contain up to three vehicles. The bot banner is retained until the next release replaces it, rather than being cleared when stock sells out. Discord acceptance depends on configuration and successful upload; a generated preview is not proof the remote banner changed. The configured artwork source can be previewed before an administrator refreshes existing placements.

### Example: one drop, three different messages

An **In Stock announcement** describes one vehicle and sends a configured role ping only on its first eligible delivery. Its **Sold Out** update changes the tracked message, switches artwork or button destinations according to the template, and does not repeat the ping. A separately deployed **Live Status** widget summarizes the active catalog in one persistent message. You can use a detailed gallery in the announcement and a single Widget Slot image in the widget without changing the archived photos.

### Test without alerting production servers

In **Admin → Testing**, designate a Test server and open **Listing Event Simulator**. Choose up to three vehicles and a lifetime from 1–60 minutes, then generate a preview. Archived samples are labelled; they can be repeated to check three-column layout. **Deploy Test Event** creates a real, labelled, time-limited event only in the selected test server. It does not alter stock, production event tracking, or role mentions. You can check its state or end it early. Changed settings and expired previews require a new preview. Test notification permissions and Discord delivery are still checked.

---

## EF Limited Presence for Windows

[Download EF Limited Presence 1.3.12](https://github.com/itschase/ef-limited/releases/tag/windows-presence-v1.3.12) · [Installation, pairing, and build guide](desktop/windows/README.md)

There are two separate functions:

- **Personal Discord activity** shows a fire-marked count such as **1 NEW LIMITED** or **3 NEW LIMITEDS** on the account signed into Discord Desktop on that PC. **Check now** refreshes verified stock from the main window. This does not replace a custom Discord status or use a personal user token. Personal activity is enabled for new installations and can be turned off without changing bot presence.
- **Bot relay** keeps the bot's own activity in sync with the website using authenticated pairing. It does not power store checks or channel alerts. In 1.3.12, the personal and bot cards are separate. They share a relay process, but changing the personal setting no longer restarts the bot connection. On a fresh PC, that process does not start until the bot operator has configured this installation. The site also has a Cloudflare Gateway path for bot presence; bot profile activity and the optional richer channel card are not the same thing.

The Activity editor has independent **In stock** and **Sold out** layouts, including each layout's text and two optional HTTPS buttons. Use quantity, bare-domain website/store variables, the singular/plural label, and verified timestamps. The elapsed timer can start at first detection or last verified check; live previews can be reset to defaults without publishing fake stock. After the last verified sellout, the configurable sold-out notice stays for **five hours by default** and remembers its expiry across app restarts. A new drop replaces it; a monitoring outage is not a sellout.

### Overview and editing

<table><tr><th>Overview</th><th>Activity editor</th></tr><tr>
<td valign="top"><img src="docs/media/presence-1.3.12-overview.png" width="292" alt="Windows overview with connection and stock timestamps, personal activity controls, update status, and recent history"></td>
<td valign="top"><img src="docs/media/presence-1.3.12-editor.png" width="440" alt="Activity editor with In Stock layout, template fields, card preview, link controls, and sold-out duration"></td>
</tr></table>

*Screenshots from the offline 1.3.12 verification build. The displayed counts are sample data.*

**Overview** owns Personal activity, **Check now**, and **Check for updates**. **Settings** handles the bot connection, pairing, and update information. **Activity editor** previews independent In Stock and Sold Out layouts before applying either. The bot can be connected while Discord Desktop is closed or a new stock check is still unverified.

### Updating and keeping your settings

Version 1.3.12 checks for updates on launch, including after the normal three-hour app restart, and on its daily timer. **Check for updates** runs the same verification immediately. The updater uses the permanent GitHub repository ID and verifies the official ZIP and SHA-256 digest before staging. The app waits for open dialogs to finish before applying. If verification fails, it leaves the installed app and local `Data` untouched.

> [!IMPORTANT]
> **Upgrading from 1.3.11 after the GitHub rename?** Its updater rejects the old URL’s redirect. Download 1.3.12 from the release above, quit the old app from its tray menu, and replace the EXE, `Runtime` folder, and bundled guide. Keep `Data`. After opening 1.3.12, use **Check for updates** to verify the new route.

---

## Website design and admin tools

- **Public experience:** dark React interface built with shadcn/ui primitives, Tailwind, Radix, Lucide, and TanStack Router/Query. The desktop navbar is text-led; mobile uses labelled icons, with the logo and Discord sign-in at opposite edges. Vehicle cards keep the New Limited Drop badge for the first 24 hours from detection, independent of whether an item sells out.
- **Archive experience:** searchable, paginated history with shareable filters and direct listing links. Keep the homepage compact and use the archive for filtering the full catalog. Administrative screens are loaded on demand.
- **Pages:** structured Shared, Home, Features, About, Privacy, and Terms editing with responsive previews, movable sections, icon choices, buttons, and optional content. Non-legal edits autosave per page and can be retried or discarded; Privacy and Terms require explicit **Review & publish**. Previewing does not publish a legal draft. The displayed check cadence is not a scheduler.
- **Operations:** monitoring/dispatch status, permission checks, metadata overrides, gallery and widget media selection, template previews, retries, bot controls, and Test-server tools. The latest saved widget choice is separate from archive slot ordering.
- **Member changelog:** members can read published releases after sign-in. Admins can review, edit, draft, publish, or withdraw a version. Saved website versions override the bundled version with the same ID, including withdrawals.

## How it fits together

| Layer | Where to look |
| --- | --- |
| Store monitor, full listing fetch, normalization | [Scrapling runner](scripts/scrapling_monitor.py), [listing content parser](scripts/listing_content.py), [price parser](scripts/listing_price.py), and [feature normalization](src/shared/features.ts). |
| Public and admin API, sign-in, app shell | [Worker entrypoint](src/worker.ts), [shared handlers](src/index.ts), [JSON APIs](src/api.ts), [OAuth and sessions](src/admin.ts), and [React UI](src/web/). |
| Verified catalog and continuity | [Scraper and dispatcher](src/scraper.ts), [durable release queue](src/releaseQueue.ts), and [R2 public archive snapshot](src/publicArchiveSnapshot.ts). |
| Discord output | [Presentation builders](src/shared/presentation.ts), [server automation](src/serverAutomation.ts), [slash commands](src/commands.ts), and [Discord transport](src/discord.ts). |
| Images and presence | [Event renderer](src/eventImage.ts), [widget artwork](src/widgetArtwork.ts), [bot banner](src/botBanner.ts), [bot Gateway](src/richPresenceGateway.ts), and [Windows app](desktop/windows/). |

**Storage:** D1 holds structured production data such as configuration and listing history. R2 stores media and supports the public archive fallback; selected widget artwork is rendered separately and served through versioned image URLs so previews and Discord can use the same revision. Durable Objects coordinate queued delivery, role rollout and the bot Gateway. KV remains a compatibility binding rather than the primary structured store. Fallback data is not treated as fresh storefront verification.

**Security and boundaries:** Discord OAuth gates account and server tools; the server checks permissions before privileged actions and validates interaction signatures. GitHub Releases contain only distributable app files, never paired credentials. Automated CI uses offline fixtures and mocked Discord; real server permissions, clipboard/setup, and Discord profile rendering still need a deployed smoke test.

---

## Set up your own environment

The hosted Watcher is ready to use as a member or server manager. The steps below are for an operator deploying a separate copy. Start with a test Discord server and separate Cloudflare resources; do not reuse the production IDs or seed data from this checkout.

### 1. Run the site locally

Install Node.js 24+ and npm. Clone [itschase/ef-limited](https://github.com/itschase/ef-limited), run `npm ci` and `npm run dev`, then open `http://localhost:3000`. The Node/Vite preview uses a local SQLite adapter and local compatibility bindings. It is for browsing and fixture-based development; it is not a production store monitor or a substitute for the Workers runtime.

### 2. Register your Discord application

In the Discord Developer Portal, create an application and bot. Copy the application/client ID and interaction public key, and identify the intended operator's Discord user ID. Under OAuth2, register the exact callback URL `<PUBLIC_ORIGIN>/auth/callback`; on a deployed HTTPS worker, register `<PUBLIC_ORIGIN>/interactions` for slash commands. The callback must exactly match the environment you are testing. Website sign-in requests `identify` and `guilds`; the separate guild install uses `bot` and `applications.commands`. Being signed into the website does not install the bot, and being a guild admin does not grant the website's master admin role. Give each test application its own token. Do not paste tokens into screenshots, issues, or README examples.

| Configuration | Purpose |
| --- | --- |
| `PUBLIC_ORIGIN` | Canonical app origin, used in callbacks, archive links, and media URLs. |
| `DISCORD_CLIENT_ID` / `DISCORD_APPLICATION_ID` | Discord application identity. For a new install these refer to the same app. |
| `DISCORD_PUBLIC_KEY` | Verifies incoming Discord interaction signatures. |
| `DISCORD_PRIMARY_ADMINISTRATOR` | Discord user ID for the master's admin workspace. It is not a bot ID or server ID. |
| `DISCORD_CLIENT_SECRET` | OAuth credential and session-signing secret, stored as a secret. |
| `DISCORD_BOT_TOKEN` | Bot authentication for Discord API and optional presence. |
| `CRON_SECRET` | Shared between the approved storefront runner and its corresponding Worker. Use a different secret for each environment. |
| `GATEWAY_TOKEN` | Separate optional Windows bot-relay pairing secret. Not a personal Discord token. |
| `DISCORD_STATUS_WEBHOOK_URL` | Optional secret for the bot's single-channel rich status card. Not needed for profile presence. |
| `DISCORD_PROFILE_ACTIVITY_PAUSED` | Leave at `true` when using the Windows bot relay or when bot profile activity is not required. The Cloudflare Gateway is gated off unless explicitly configured to run. Personal Windows activity is independent. |
| `EF_BOT_BANNER_ENABLED` | Optional bot-banner automation; enable after verifying your Discord app identity and generated artwork. This does not turn on drop announcements. |

Use the configuration names in [.env.example](.env.example) and [the Worker](wrangler.toml). Set local values in your process environment. Keep the actual OAuth secret, bot token, runner secret, relay keys, and webhook URL out of Git and frontend code.

### 3. Provision and deploy a Worker

1. In Cloudflare, provision a **D1 database**, **R2 bucket**, and the **compatibility KV namespace**. Set their own IDs/names in your Wrangler environment. Use the binding names `DB`, `MEDIA_BUCKET`, and `DISCORD_BOT`.
2. Keep the SQLite-backed Durable Object exports/bindings for `RELEASE_QUEUE`, `NOTIFICATION_ROLES`, and `RICH_PRESENCE_GATEWAY` when deploying those features. The D1 adapter initializes its supported schema through the application; do not point a preview at a live database just to test setup.
3. Replace environment-specific names, origins, Discord IDs, and seeded bot-banner variables. Do not copy the production banner seed into a fork. Set real secrets using the Worker dashboard or Wrangler's secret mechanism, not `[vars]`.
4. Build with `npm run build`, dry-run with `npm run check:worker`, and deploy to your designated environment. The Worker entrypoint and asset binding must include the Vite output under `dist/client`. Register slash commands from **Admin → Bot Control** after interactions are reachable.
5. Sign in as the configured operator, install the bot in a test guild, set a test announcement channel, run **Check Permissions**, then test an alert and deploy/refresh a widget. A locally successful build does not verify callback settings, Discord role hierarchy, or event permissions.

For a local-only build, use `npm run dev`; for a Cloudflare dry run, use `npm run check:worker`. Do not confuse either with an authorized deploy. For a self-hosted production rollout, make sure connected Workers Builds watches only the intended branch. Use a separately configured staging worker and a test guild for first-time previews.

### 4. Configure the store runner and verify the first check

The [Scrapling workflow](.github/workflows/store-monitor.yml) shows the Python/Chromium dependencies and how it supplies the Worker URL and matching `CRON_SECRET`. For a fork, point its runner at your own origin rather than the checked-in production URL. Start with one manual run in the test environment. Verify the monitor result, the last successful check, and a listing in the archive before enabling recurring checks. Keep only one authoritative runner per environment.

The scheduled Workflow can be delayed even when its cron is configured. The website's expected cadence is a presentation and status input, not a control over GitHub's schedule. The Cloudflare minute trigger wakes delivery/role/presence jobs and performs no additional storefront scan. Never use old availability to simulate a real sellout.

### First-run acceptance checklist

Use a test deployment and a test guild. These are success signals, not instructions to exercise production:

| Surface | Verify before announcing readiness |
| --- | --- |
| Worker and SPA | Sign-out screens and direct route reloads serve the real app. `GET /health` shows expected bindings; this alone does not prove a successful store scan. |
| Store state | Public status distinguishes the last attempt from the last successful verification. After a verified check, the current-vehicle-ID API reports `verified: true`. Do not interpret an unavailable or unverified result as zero stock. |
| Discord delivery | A test alert lands once without role pings; an in-place widget refresh keeps the same tracked message. Check event creation only when enabled. |
| Artifact parity | Preview and sent message resolve the same template and artwork. Check Widget Slot and Primary separately, and confirm old raw gallery order still works. |
| Windows | With Discord Desktop open, test **Check now**, count changes, the separate sold-out layout, and expiry over an app restart. Test updating with the exact signed-off ZIP before declaring an updater change released. |
| Error recovery | Check a stale or rejected fixture. Verify existing archive state remains and a retry does not produce an unrelated post. |

### 5. Install Windows Presence separately

For a standard install, use the official Windows x64 ZIP, install 64-bit Node.js 22+ under Program Files, extract the whole ZIP to a writable directory, and keep the EXE beside `Runtime`. Open Discord Desktop and allow activity sharing. Use the main-window **Check now** to distinguish a verified stock result from an unavailable Discord connection. You do not need a personal Discord token. If **Setup needed** remains on a fresh install, ask the operator who owns the bot to configure the installation. The current tray does not have an unpaired personal-only startup mode. Do not share a bot token or pairing secret as a workaround.

Only the bot operator should follow the [pairing and key-rotation guide](desktop/windows/README.md#pair-this-website). Verify the relay from a test scope before opting an installation in. Keep local `Data` when replacing files, and do not copy Windows-protected credentials from one account or PC as a way to transfer pairing.

---

## Advanced workflows and implementation

### Verification, delivery, and recovery

```mermaid
flowchart LR
    Store["Everfall Limited Cars"] --> Runner["Scheduled runner: category + listing details"]
    Runner --> V{"Snapshot safe to apply?"}
    V -- "No" --> Keep["Keep verified stock and record the failed check"]
    V -- "Yes" --> Q["Durable release queue"]
    Q --> DB["D1 catalog, settings, and delivery history"]
    Q --> R2["R2 media and archive snapshot"]
    DB --> Web["Homepage, archive and verified presence snapshot"]
    R2 --> Web
    Q --> Discord["New announcements or in-place edits"]
```

- **Identity before availability.** The store's package ID is the join key for observations, archive images, announcements, and admin overrides. Publication state, active stock, and historical detection/sellout timestamps are separate concerns. A page omission, empty response, or transport error is not equivalent to a verified status transition.
- **Presentation precedence.** Store facts are parsed and normalized, then the saved operator overrides determine effective display. The exact copies rendered to the web and Discord can differ by template without changing the underlying observation. The price path is authenticated and is not part of shared catalog JSON.
- **Dispatch continuity.** The release queue retains work through transient processing/storage trouble. Known destinations and tracked Discord receipts support in-place updates without sending another mention. D1 outages can leave the latest R2 archive readable; the fallback is explicitly last-known data and does not claim fresh stock. Discord transport handles rate limits; avoid repeatedly forcing full dispatch to work around a delivery error.
- **Artwork revisions.** The media archive and gallery ordering do not depend on widget selection. An explicit widget selection records a source slot/revision; one output URL identifies a crop revision so a cached Discord image cannot silently become a different image. Re-rendered gallery attachments, event artwork, the bot banner, and a single-image widget are separate placements. Preview a changed selection, then explicitly update tracked messages when required.
- **Scoped Discord rendering.** Announcement templates can use tokens such as `{vehicle_name}`, `{short_description}`, `{features}`, and `{last_verified}`; widgets use values such as `{active_count}`, `{recent_releases}`, and `{last_successful_check}`. The [template variable catalog](src/shared/variables.ts) records supported scopes. Do not assume a Windows activity token works in the website template editor. Text is normalized, mentions are controlled, and payloads are checked against Discord limits.
- **Recovery without reposting.** Use a scoped automation retry after resolving permissions, or refresh an existing deployment after adjusting presentation. A manual edit is not a fresh store observation. A Discord event test is separately published into the designated Test server and cannot confirm live store behavior.

### Read-only signals versus actions

| Endpoint or control | What it tells you or does |
| --- | --- |
| `GET /health` | Worker and binding check with monitor timing where available. It does not run a store scan. |
| `GET /api/public/heartbeat` | Lightweight monitor heartbeat. Useful when diagnosing public status without loading all listing data. |
| `GET /api/public/current-vehicle-ids?dropTiming=1` | Current verified stock signal for presence, with verification time and verified drop timing when available. A transport error is not sold out. |
| `GET /api/public/bot-banner` | Last publication receipt/image when known. A missing confirmation is not proof that a composite couldn't be generated. |
| **Check Permissions** | Inspects Discord readiness for a selected server without posting a test. |
| **Update Deployed Messages** | Edits selected existing tracked Discord messages using saved configuration. Review scope before running; this is a write action. |
| Protected `/cron` | Maintainer-managed runner entry point, not a health probe. Leave invocation to the configured runner or a deliberate test in an isolated environment. |

### Operations and usage

| Symptom | What to check first |
| --- | --- |
| Sign-in loop or Discord callback error | Compare public origin and redirect URI, including scheme and path. Verify that app ID and client secret belong to the same environment. |
| The monitor says “awaiting verification” | Check the latest runner logs, origin and shared secret. Leave verified archive records alone while investigating the store response. |
| Archive works but server controls or live data do not | Check D1 availability and the monitor health indicator. A delivered archive page may be a fallback, not evidence that database writes succeeded. |
| Discord widget is stale | Confirm destination permission and the tracked message. Check the last successful authoritative scan. If design changed, preview first, then update deployed messages. |
| Only one target fails to refresh | Use that destination's logs or recovery controls. Do not repost the full catalog or mention everybody again to fix a single target. |
| Windows says it cannot verify/stage a release | Confirm you used the official ZIP. Install manually if the installed version still uses the old GitHub URL; quit first and leave `Data` in place. Never disable the digest check. |
| Personal Discord card is absent | Open Discord Desktop, enable its activity sharing and the personal-activity toggle, then use **Check now**. Check whether verified stock is active or the sold-out window has expired. |
| Bot profile changes but channel widget does not (or vice versa) | They use distinct delivery paths. Check the bot relay/Gateway separately from the channel deployment and its message permissions. |

Monitor Workers invocations, D1 rows read/written, Durable Object request counts and R2 operations separately in Cloudflare. Rows read measure database work, not visitors. A Worker resource error is not evidence that a D1 daily quota was exhausted. For a spike, group by Worker and time window before attributing it to monitoring or caching. Old logs and older usage windows should not be mistaken for a current outage.

---

## Develop and deploy

Use Node.js **24+** for repository development, then run these checks before proposing a change.

```sh
npm run lint
npm test
python3 -m unittest discover -s scripts -p 'test_scraper_pricing.py'
node --test desktop/windows/presence.test.mjs
npm run build
npm run check:worker
```

- GitHub Actions runs independent npm and frozen Bun verification; pushes to `staging` can deploy staging after checks. Production uses connected Cloudflare Workers Builds on `master`. The GitHub repo is `itschase/ef-limited`; the existing production Worker and public hostname **were not renamed**. See [deployment configuration](wrangler.toml) and [CI](.github/workflows/deploy.yml).
- Keep `package-lock.json` and `bun.lock` aligned with `package.json`. Use the version in [.bun-version](.bun-version) and run `npm run check:lockfiles` before pushing dependency changes.
- Configure a separate Discord application and resource bindings for staging. Supply `DISCORD_CLIENT_ID` / `DISCORD_APPLICATION_ID`, `DISCORD_PUBLIC_KEY`, `DISCORD_PRIMARY_ADMINISTRATOR`, and `PUBLIC_ORIGIN` as appropriate. Set `DISCORD_CLIENT_SECRET`, `DISCORD_BOT_TOKEN`, `CRON_SECRET`, and optional relay or webhook secrets only in approved secret storage. Discord OAuth callback: `<PUBLIC_ORIGIN>/auth/callback`; interactions: `<PUBLIC_ORIGIN>/interactions`.
- The [store monitor workflow](.github/workflows/store-monitor.yml) declares a seven-minute GitHub cron and skips without its secret. GitHub can delay scheduled runs. Other installations can use a separately configured runner. The public expected cadence is adjustable through Shared content, with a source fallback of 15 minutes; changing that display does not reschedule a runner. Avoid overlapping authoritative runners.
- For bundled member release notes, edit the marked website section of [CHANGELOG.md](CHANGELOG.md) and run `npm run changelog:generate`. Commit both the source and its generated catalog. Use the next version rather than overwriting member release history.

Read the [validation notes directory](docs/validation/) for scoped test evidence and operational follow-ups. Use a visible source change and an exact release tag to distinguish fixes in source from fixes shipped to Windows. A GitHub repository rename does not rename storage buckets, Discord app IDs, Worker routes, or the installed Windows executable. UI foundations are adapted from [shadcn-admin](https://github.com/satnaing/shadcn-admin) (MIT); upstream attribution is separate from the EF Limited maintainer identity.
