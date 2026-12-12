EF LIMITED PRESENCE FOR WINDOWS
Version 1.3.2

This optional tray app updates the EF Limited bot's Discord profile activity
from the Watcher website. It does not send release alerts or run store checks.

PERSONAL DISCORD ACTIVITY
With Discord Desktop open and activity sharing enabled, turn on Personal
Discord drop activity in the tray menu. It shows a fire emoji and the count
of currently offered limited vehicles, then decreases as they sell out.
At zero it clears only this app's activity, not your custom status. No
personal token, app setting changes or new Discord login are needed.
Settings > Check now refreshes stock and reports whether Discord accepted it.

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
presence only. It restarts quietly after three hours, waiting if a dialog\nor update is open. While the executable is open it asks Windows not to idle
sleep. The display can still sleep; shutdown and manual sleep still work.

UPDATES
Settings displays the installed version and offers Check for updates.
Automatic checks verify and stage only official Windows GitHub releases.
When opened, the app automatically verifies and installs an available update\nand reopens itself. Daily checks only stage updates.
Choose Apply verified update in the tray if you prefer to apply sooner.
Credentials, history and release alerts are not changed.

Source: https://github.com/itschase/everfall-limited-watcher
