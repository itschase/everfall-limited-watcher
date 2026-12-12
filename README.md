# EF Limited

**Know when [Everfall](https://everfallcommunity.com/)'s limited vehicles drop, get notified in Discord, and keep the listing after it sells out.**

[Live site](https://everfall-limited-watcher.itschase.workers.dev/) · [Features](https://everfall-limited-watcher.itschase.workers.dev/features) · [Vehicle archive](https://everfall-limited-watcher.itschase.workers.dev/history) · [Windows downloads](https://github.com/itschase/ef-limited/releases) · [Changelog](CHANGELOG.md)

EF Limited, also known as Everfall Limited Watcher, follows the [Everfall Community](https://everfallcommunity.com/) Limited Cars store. It records verified releases, preserves their photos and details, and keeps Discord announcements and live status widgets current. It is operated by [itschase](https://github.com/itschase) and is not affiliated with [Everfall](https://everfallcommunity.com/) or Tebex. It does not sell vehicles, reserve stock, or handle checkout.

## Start here

| If you want to… | Start with… |
| --- | --- |
| See the latest releases | Open the home page. It shows the three most recent vehicles; **View All Vehicles** opens the archive. |
| Find a past drop or its original photos | Sign in with Discord and open **Drop History**. Search, filter by availability, or share a vehicle's permanent `/history/{packageId}` link. |
| Receive new-drop alerts | Install the bot, choose an announcement channel, and optionally configure mention roles. |
| Keep one Discord message up to date | Preview and deploy a **Live Status** widget. It is separate from individual drop announcements. |
| Show drops on your own Discord profile | Install [EF Limited Presence for Windows](desktop/windows/README.md) and open Discord Desktop. |
| Customize the web site or Discord output | Use the master administrator's Pages, Embeds, Images, and Bot Control tools. |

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

### What happens in common situations?

| Situation | Expected behavior |
| --- | --- |
| Two or three cars arrive in a single verified check | Each vehicle retains its own page and announcement. The release artwork can represent up to three vehicles from that batch. |
| One of several active cars sells out | Its tracked announcement changes to Sold Out without pinging roles again. The live widget reflects the remaining stock; Windows presence reduces its count. |
| The last active vehicle sells out | The archive stays available. The live widget shows no active stock, and personal presence can switch to its separate sold-out layout for the configured duration. |
| The store is blocked or times out | Preserve last verified stock and don't send false sold-out edits. A stale monitoring indicator is not a new stock result. |
| A Discord message was deleted or the bot lost permission | Check the dashboard and destination permissions before redeploying. Retrying a tracked automation is not a new release or a new store scrape. |
| A new photo should appear on widgets but not reorder the gallery | Choose **Set Widget**, then refresh the tracked messages that should use it. Primary and gallery order remain independent. |

## Discord setup

1. Use **Add to Discord** and authorize the bot for the target server.
2. Sign in to the website with **Manage Server** or **Administrator** access. In **Dashboard → Channel & Roles**, choose the announcement channel and optional mention roles.
3. Under **Widgets**, preview and explicitly deploy a live status widget. You can preview, refresh, move, or remove a tracked deployment.
4. Under **Customizations**, optionally enable listing pins, widget pins, sticky placement, or Discord events. Saving settings does not send announcements, move widgets, or create events; enabled automation runs against verified state. Check permissions without sending anything.

The usual channel permissions are **View Channel**, **Send Messages**, and **Embed Links**; widget inspection/sticky placement also needs **Read Message History**. Provide the applicable pin, event, or thread permissions only for features you enable. Role assignment requires a role the bot can manage, even when Discord permits mentioning an existing role the bot cannot assign. Optional pins, sticky mode, and event automation start disabled. Sticky placement has a 15-minute movement cooldown and does not listen to every Discord message in real time.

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

### Test without alerting production servers

In **Admin → Testing**, designate a Test server and open **Listing Event Simulator**. Choose up to three vehicles and a lifetime from 1–60 minutes, then generate a preview. Archived samples are labelled; they can be repeated to check three-column layout. **Deploy Test Event** creates a real, labelled, time-limited event only in the selected test server. It does not alter stock, production event tracking, or role mentions. You can check its state or end it early. Changed settings and expired previews require a new preview. Test notification permissions and Discord delivery are still checked.

## EF Limited Presence for Windows

[Download EF Limited Presence 1.3.11](https://github.com/itschase/ef-limited/releases/tag/windows-presence-v1.3.11) · [Installation, pairing, and build guide](desktop/windows/README.md)

There are two separate functions:

- **Personal Discord activity** shows a fire-marked count such as **1 NEW LIMITED** or **3 NEW LIMITEDS** on the account signed into Discord Desktop on that PC. **Check now** refreshes verified stock from the main window. This does not replace a custom Discord status or use a personal user token. Personal activity is enabled for new installations and can be turned off without changing bot presence.
- **Optional bot relay** keeps the bot's own activity in sync with the website. This is for the bot operator, uses authenticated pairing, and is not required for personal activity, stock checks, or channel alerts. The site also has a Cloudflare Gateway path for bot presence; bot profile activity and the optional richer channel card are not the same thing.

The Activity editor has independent **In stock** and **Sold out** layouts, including each layout's text and two optional HTTPS buttons. Use quantity, bare-domain website/store variables, the singular/plural label, and verified timestamps. The elapsed timer can start at first detection or last verified check; live previews can be reset to defaults without publishing fake stock. After the last verified sellout, the configurable sold-out notice stays for **five hours by default** and remembers its expiry across app restarts. A new drop replaces it; a monitoring outage is not a sellout.

The custom Windows shell exposes personal activity, **Check now**, and **Check for updates** without digging through Settings. It keeps a bounded local activity history, restarts quietly about every three hours when safe, and can install verified updates at launch or after the periodic update check. Updating keeps the local `Data` directory. Older binaries still pointing at the retired repository URL may show an update verification error after the rename; use the release ZIP manually if that happens, not an unofficial download.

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

## Develop and deploy

Node.js **24+** is required for the repository's local SQLite adapter. From the repo root:

```sh
npm ci
npm run dev
```

Open `http://localhost:3000`. Public local pages work without Discord credentials. Authenticated tools need an application configured for the same preview origin. See [the environment example](.env.example); pass environment variables to the process rather than assuming the Node server loads a file.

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

Read the [validation notes directory](docs/validation/) for scoped test evidence and operational follow-ups. UI foundations are adapted from [shadcn-admin](https://github.com/satnaing/shadcn-admin) (MIT); upstream attribution is separate from the EF Limited maintainer identity.
