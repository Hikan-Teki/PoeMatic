# Optional Windows account connection

PoeMatic is an independent fan project. It is not affiliated with or endorsed by Grinding Gear Games.

**The default build has account connection disabled.** The bridge has been tested with simulated responses. A real GGG login still needs an [approved registration](https://www.pathofexile.com/developer/docs#gettingstarted) and a live compatibility test. The public website has no OAuth callback or account service.

## Follow local saves without a PoeMatic login

1. In Path of Building Community for PoE 2, use its own account connection to import both **Passive Tree and Jewels** and **Items and Skills**. Save a dedicated file such as `Forest.xml` under `Documents\Path of Building (PoE2)\Builds`. Keeping experiments in a separate file helps distinguish equipped items from a planned setup.
2. Launch `PoeMatic.exe --companion "Forest.xml"`. To also follow a game plan under `Documents\My Games\Path of Exile 2\BuildPlanner`, use `PoeMatic.exe --companion "Forest.xml" "Route.build"`. You can use these arguments in a Windows shortcut. Supply file names only.
3. To update from the game, reimport both parts in PoB and save the same XML. PoeMatic refreshes after the files settle, including while its window is hidden. A local edit in PoB also changes this snapshot. PoeMatic cannot refresh the account itself through PoB. No other application's tokens, cookies or client IDs are needed.

The desktop app checks the named files only. It does not scan the folders, access PoB's login state or write to either file. The XML limit is 4 MiB and the optional plan limit is 512 KiB. Missing or unfinished files leave the last readable pair in place while the app retries. Changing profiles or taking over with a manual import stops the link for that window. Reopen the shortcut to reconnect.

## Maintainer setup

1. Obtain a GGG **public** desktop OAuth client for PoeMatic. Follow the [authorization documentation](https://www.pathofexile.com/developer/docs/authorization). Register the exact redirect URI `http://127.0.0.1:48192/callback` and the single scope `account:characters`.
2. Build the web assets and Windows folder from the repository root. Use a Windows x64 machine with the .NET SDK and .NET Framework 4.8 targeting pack. Running the app requires .NET Framework 4.8 and the Microsoft Edge WebView2 Runtime.

   ```powershell
   npm ci
   npm run build
   dotnet publish desktop/PoeMatic.csproj -c Release -o out/PoeMatic
   ```

3. Supply the following process environment variables through the maintainer's local launch environment before starting `out\PoeMatic\PoeMatic.exe`. Restart the app after a change.

   | Variable | Value |
   | --- | --- |
   | `POEMATIC_CLIENT_ID` | Registered public client ID for this product |
   | `POEMATIC_CONTACT` | Maintainer contact email for the API User-Agent |

   Leave both unset for ordinary offline builds. Missing or malformed configuration disables the connection. GGG validates registration during authorization. Keep configuration out of source control and distributed binaries. Never enter a client secret, another tool's client ID, a session cookie or a password into PoeMatic.

4. In the Windows app, open **Character** and select **Connect PoE account**. The app opens GGG's authorization page in the default browser. GGG warns that it cannot verify the authenticity of a [public client](https://www.pathofexile.com/developer/docs/authorization). Continue only if you initiated the connection, recognize the app and accept the requested character and inventory access. If the loopback port is busy or consent takes longer than two minutes, restart sign-in.
5. The browser returns to the loopback address. The brief message that you can close the tab means the app received a response. The same message can follow a denial. Do not share the callback URL, which can contain a temporary code. Return to PoeMatic to see any error or select a character from the list.

## Data and control flow

- Login opens a short-lived IPv4 loopback listener bound exclusively to port 48192. The browser receives a fresh state value and an S256 PKCE challenge. The verifier stays in the native process. The listener checks the callback method, path, host and state before accepting a single code.
- The native client immediately exchanges a valid code at `https://www.pathofexile.com/oauth/token`. It accepts only a bearer grant scoped to `account:characters`. The client ignores refresh tokens. An access token stays in process memory. At the next account operation, the app discards it if the shorter of the returned lifetime and ten hours has passed, allowing a 15-second safety margin.
- The only account data requests are [list characters and get character](https://www.pathofexile.com/developer/docs/reference#characters) on `https://api.pathofexile.com/character/poe2`. Detail requests require an exact name from the connected character list. Native requests use the configured client ID, assembly version and maintainer contact in the User-Agent, a 15-second timeout and a 4 MiB response limit. The client checks quota headers and Retry-After seconds. There is no automatic account polling.
- The packaged page runs at the local WebView2 origin `https://poematic.local`. The native bridge checks the origin and page path. The page receives names, classes, levels and leagues for selection. **GGG's character response includes inventory.** The native app receives that response and filters it before passing selected equipment, gems, jewels and passives to the page. It excludes carried inventory, account identifiers, item notes and raw errors. It never forwards the authorization code, credentials or tokens to the WebView. PoeMatic requests no stash or trade permission.
- Disconnect cancels pending work and drops the local session. Closing the app also clears its session. Hiding the window leaves the session active. To revoke access at GGG, choose **Revoke Access** in [Authorised Apps](https://www.pathofexile.com/my-account/applications). The desktop client requests no revocation scope.

## What stays after disconnecting

The tracker remembers the imported level and a recognized league in the active profile. If you explicitly create a draft from a character, the local build library can retain its class, mapped gem groups and passive IDs. The snapshot converter excludes the character name, equipment, inventory and account identifiers. A share link places a compressed copy of the guide in the URL fragment. Anyone with it can read the guide, including author details and notes you entered. Review them before sharing.

The local file options are separate from OAuth. A linked PoB XML and optional [Build Planner file](https://www.pathofexile.com/developer/docs/game) are passed to the local page for parsing. Windows zone tracking uses the running game's executable path, process ID and start time to locate `logs\Client.txt` and filter area events. Turning it on reads at most the last 8 MiB, then checks for appended events every second. Only an area code and feed status reach the local page. The web page cannot specify a path. The toggle is per profile and independent of character import.

Selecting `Client.txt` manually reads up to the last 8 MiB locally for recent area and level events, which can include party member names. Where the browser grants a file handle, the tracker checks for changes every five seconds until stopped or the profile or window closes. The item comparison tool accepts manually pasted text. It does not poll the clipboard. Trade links open in an external browser with the selected league and search filters.

## Verification without a GGG account

From the repository root run `npm run build`, then `dotnet run --project desktop/smoke/PoeMatic.Smoke.csproj -c Release`. Leave port 48192 free. The test uses a hidden WebView2 fixture and its own test profile. It simulates browser redirects over loopback and replaces GGG HTTP calls with an in-process handler. It checks PKCE, callback rejection, the exact scope, name selection, field filtering, request throttling, logout and cancellation. It also checks app navigation, mini mode, both file export types and local refresh with synthetic saves, incomplete writes, recovery and disconnection.
