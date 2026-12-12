# EF Limited Presence for Windows

This optional app keeps the EF Limited bot's **profile activity** in sync with the website. It does not receive shop events, send channel alerts, change guild settings, or affect store checks. The website still decides the text and when to show activity. When it is available, the app checks for changes every two minutes; it uses no Cloudflare Gateway Durable Object.

## Personal Discord drop activity

In **Settings**, turn on **Personal Discord drop activity**. Select **Check now** to fetch stock immediately and see whether Discord confirmed the activity. The tray menu also offers both controls. With Discord Desktop open and activity sharing enabled, the account signed into Discord on this PC will see an activity with the fire emoji and current verified count, for example **2 NEW LIMITED**. The count stays visible while those drops are in stock, decreases as the store confirms sellouts, and clears when none are left. An unverified scan is not treated as a sellout. A prolonged outage hides the activity instead of displaying stale stock indefinitely.

This is a separate Discord activity, not a change to the user's custom status. Disabling the feature or quitting removes only this app's activity. No personal account token, new OAuth connection, or Developer Portal change is needed. The bot's existing activity is unaffected.

## Build and open

Requires Windows with .NET Framework 4.x and Node.js 22+ installed under Program Files. From this repository, run:

```powershell
.\desktop\windows\Build-PresenceTray.ps1 -OutputDirectory 'D:\Platforms\Windows Applications\EF Limited Presence'
```

Quit the running tray app before upgrading. Open `EF Limited Presence.exe` from the top-level directory. Its supporting files go under `Runtime`; Windows-encrypted credentials and local status go under `Data`. Keep the `Data` directory across upgrades. Do not add it, credentials, executables, or status files to Git. Windows login startup is optional: add a shortcut to the executable with the `--tray` argument to your Startup folder, or use your normal Windows startup manager. The startup argument hides the window without opening the setup prompt. Closing/minimizing hides the window; **Quit** in the tray stops only presence. While the app is open it asks Windows not to idle-sleep without keeping the display on; manual sleep, system policies and shutdown can still interrupt it.

## Package a standalone release

Run `.\desktop\windows\Package-PresenceTray.ps1 -OutputDirectory <directory>` from the checkout. The script uses a fresh staging folder, audits the five allowed ZIP entries, and writes a SHA-256 checksum file beside the archive. Upload only the ZIP and checksum to GitHub Releases; do not upload the staging folder or an already configured installation.

## Using the tray app

The main window shows only Discord connection status, website activity, and recent changes. The history view retains the latest 60 changes on this PC. It stores timestamps and a fixed event label, not credentials, activity text, IDs, or duplicate website polls.

On first launch, an unconfigured installation opens guided setup. Existing legacy installs can keep working while you choose **Finish setup**. After successful pairing, use **Settings** for connection checks, rotation, and reset. Settings never displays saved keys or bot tokens.

The relay resumes its Discord session after a temporary drop. If the child process stops unexpectedly, the tray app makes at most three local restart attempts at 5, 15 and 45 seconds. While the tray stays open, it restarts itself quietly every three hours to refresh the app. It waits if you are using a dialog or an update is in progress. History is kept on disk and saved off the window thread. A definite credential rejection or sustained outage reveals the main window once, without stealing focus or reopening setup. After retries stop, use **Restart relay** from the tray. No Cloudflare schedule or extra health requests are required.

## Windows update checks

On launch, the app checks, verifies and applies an available update, then reopens itself. It checks public GitHub Releases in the fixed `itschase/everfall-limited-watcher` repository on startup and once per day while the tray runs. You can also choose **Settings → Check for updates**, or **Check for Windows updates** from the tray. It ignores repository HEAD, drafts, prereleases, and unrelated tags. It accepts only a newer stable `windows-presence-vX.Y.Z` release with the correctly versioned `EF-Limited-Presence-X.Y.Z-windows-x64.zip`, a GitHub-provided SHA-256 digest, and the expected safe archive contents. Daily and manual checks still stage without restarting the active app. Updates stay in `Updates` beneath the installation; existing app files and `Data` are not changed.

After an update is verified, choose **Apply verified update** from the tray. The updater checks the official digest again and prepares the new app files before restarting. It switches the top-level executable atomically and keeps the previous executable and runtime for rollback. A Windows startup failure restores the verified backup where possible. No `Data` files are moved or read by the updater. Verified updates stage automatically, without interrupting presence. On the next clean launch the app attempts to apply a previously staged update before starting the relay. First-run setup, an already running receiver, and an update handoff relaunch won't auto-apply. A failed preparation starts the current version and is not retried automatically for that version. You can still use Apply verified update from the tray. Settings shows the installed version. Publish this Windows release as the distinct `windows-presence-v1.3.2` tag; leave existing release assets immutable. Future updater-compatible releases must retain the versioned Runtime lookup and startup acknowledgement.

## Pair this website

1. Open **Setup** in the app or tray menu. In a new installation, provide the existing EF Limited **Discord bot token** from your secure store. In an upgraded installation, leave the field blank to reuse the saved bot token. The bot token is only sent to Discord.
2. Choose **Generate Gateway token** to make a random 256-bit pairing key. In [Cloudflare Workers & Pages](https://dash.cloudflare.com/), open the **Everfall Limited Watcher** Worker → **Settings** → **Variables and Secrets**, and add it as a **Secret** named `GATEWAY_TOKEN`. Do not use a plain variable or reuse the Discord bot token or an Intendant key. Apply the Worker setting before pairing; never paste the key into GitHub or chat.
3. Choose **Verify and save**. The app proves control of the new key to the Watcher endpoint (no database access), and verifies the bot identity at Discord, before replacing the Windows-encrypted settings. A failed check leaves the prior local credentials intact. On startup it checks the website proof again; every activity read is authenticated. If a paired key is denied, the app never retries with the Discord bot token.
4. After verifying the app shows the website was read, set `EF_PRESENCE_RELAY_LEGACY=false` on the Worker (a non-secret setting). This disables compatibility for older installations that sign with the bot token. Deploying the code alone does not disable existing applications.

To rotate, reopen **Setup**, generate a replacement, update the Worker Secret, and verify/save. To avoid an interruption between the Worker update and the local switch, stage the current (old) key from your secure store as `GATEWAY_TOKEN_PREVIOUS` while changing the current primary secret, then remove the previous secret immediately after the new app confirms a read. If the old key is compromised, skip the overlap and rotate immediately.

Use **Settings → Reset pairing** to remove only this PC’s encrypted website key. The app preserves the Discord bot token, stops the relay, and requires another verified pairing rather than falling back to legacy authentication. Reset does not revoke the Worker Secret; rotate or remove it in Cloudflare if necessary. Losing a website key does not require resetting the Discord bot token.
