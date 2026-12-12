EF LIMITED PRESENCE FOR WINDOWS
Version 1.3.11

The tray app can show a personal Discord drop activity and can update the
EF Limited bot's separate profile activity. It does not send announcements
or run storefront checks.

PERSONAL DISCORD ACTIVITY
Personal Discord drop activity is on for fresh installations. Existing settings
carry over. It shows the current verified count and links to EF Limited Watcher
and Everfall Store with Discord Desktop open and activity sharing enabled.
The count decreases as vehicles sell out.
After the last verified sellout, it shows the separate sold-out layout for
five hours by default. Change Sold-out hours in the Activity editor; the
original expiry survives a restart. After expiry, only this app's activity
clears, not your Discord custom status. No personal Discord token is used.
On a fresh PC, this version still needs bot-operator setup before its shared
relay can run either activity. Do not share a bot token to bypass setup.
Check now on the main window refreshes stock and reports whether Discord accepted it.

Use Activity editor to preview templates and button links, then Save and
apply to refresh with real stock. Reset to default restores the original
layout when saved. Sample counts never go to Discord.

INSTALL
1. Install Node.js 22 or later (64-bit) in Program Files.
2. Extract the complete ZIP to a normal writable folder on your PC.
   Keep EF Limited Presence.exe beside the Runtime folder. Do not run from
   inside the ZIP.
3. Open EF Limited Presence.exe. For an upgrade, quit the old app and
   preserve its Data folder. Only the EXE, Runtime and this readme need
   replacing.

SETUP
1. On first launch, guided setup opens. If upgrading from a legacy config,
   choose Finish setup. Enter the existing EF Limited Discord bot token, or leave the
   field blank if this PC already has the correct one stored. The token only
   goes to Discord.
2. Generate a Gateway token. In Cloudflare, open the everfall-limited-watcher
   Worker > Settings > Variables and Secrets. Add GATEWAY_TOKEN as a
   Secret (not a plain variable). Apply the setting. Do not reuse the bot token
   or a key from another app. Do not paste either credential into chat or GitHub.
3. Click Verify and save. The app saves the verified pairing encrypted for
   your Windows account. Check that Website read shows a valid timestamp.
4. After moving every older EF presence app to the new pairing, set the
   non-secret EF_PRESENCE_RELAY_LEGACY=false on the Worker.

After pairing, use Settings to check the connection, rotate the gateway key,
or reset local pairing. The main window shows connection, website activity
and recent history. History saves the latest 60 changes without raw data.
For rotation, choose Rotate gateway key and generate a replacement. To avoid a gap,
temporarily set GATEWAY_TOKEN_PREVIOUS (Secret) to the old key while
applying the new key. Remove the previous key after verification. For a
compromised key, skip overlap and rotate immediately. Reset pairing removes
only the website key on this PC, stops the relay, and keeps the encrypted
Discord token. Pair again to resume. Reset does not change Cloudflare.

The app can launch hidden at sign-in via a Windows startup shortcut with
--tray. Closing the window hides the app. Quit from its tray menu to stop
presence only. It restarts quietly after three hours, waiting if a dialog
or update is open. While the executable is open it asks Windows not to idle
sleep. The display can still sleep; shutdown and manual sleep still work.

UPDATES
Check for updates on the main window verifies, installs and reopens automatically.
Launch and daily checks do the same. No tray action is required. Install
waits for open dialogs to finish and never changes credentials or history.
A binary using the old GitHub repository URL may reject the rename redirect.
If that happens, quit the tray app and install the official ZIP manually,
keeping Data. Do not disable the updater's digest checks.

Source: https://github.com/itschase/ef-limited

The Activity editor has separate In stock and Sold out layouts. Save independent text and up to two HTTPS buttons for each state. The sold-out duration and existing in-stock layout are preserved.
