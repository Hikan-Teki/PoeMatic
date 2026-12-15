# Optional Windows account connection

PoeMatic is an independent fan project. It is not affiliated with or endorsed by Grinding Gear Games.

**The default build has account connection disabled.** GGG's [developer portal](https://www.pathofexile.com/developer/docs) said it could not process new applications when checked on 15 December 2026. PoeMatic had no registered client at that point. The bridge has been tested with simulated responses. A real GGG login still needs an approved registration and a live compatibility test.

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

4. Start the connection in the Windows app. Sign in on GGG's website in the default browser and review the account permission. Return to PoeMatic to select a character. If the loopback port is busy or consent takes longer than two minutes, restart sign-in.

## Data and control flow

- Login opens a short-lived IPv4 loopback listener bound exclusively to port 48192. The browser receives a fresh state value and an S256 PKCE challenge. The verifier stays in the native process. The listener checks the callback method, path, host and state before accepting a single code.
- The native client exchanges the code at `https://www.pathofexile.com/oauth/token`. It accepts only a bearer grant scoped to `account:characters`. The client ignores refresh tokens. An access token is held in memory for up to the shorter of its returned lifetime and ten hours, with a 15-second safety margin checked before use.
- The only data requests are [list characters and get character](https://www.pathofexile.com/developer/docs/reference#characters) on `https://api.pathofexile.com/character/poe2`. Detail requests require an exact name from the connected character list. All API calls use the documented User-Agent, a 15-second timeout and a 4 MiB response limit. The client respects quota headers and Retry-After, with no automatic polling.
- The local page receives names, classes, levels and leagues for selection. The chosen character's equipment, gems, jewels and passives pass through a field allowlist. The bridge drops inventory, stash, account identifiers, item notes and raw errors. It never forwards the authorization code, credentials or tokens to the WebView. The broader GGG permission may mention inventories.
- Disconnect cancels pending work and drops the local session. Closing the app also clears its session. Hiding the window leaves the session active. To revoke access at GGG, use the [account applications page](https://www.pathofexile.com/my-account/applications). The desktop client requests no revocation scope.

## Verification without a GGG account

From the repository root run `dotnet run --project desktop/smoke/PoeMatic.Smoke.csproj -c Release`. Leave port 48192 free. The test uses a hidden WebView2 fixture and its own test profile. It simulates browser redirects over loopback and replaces GGG HTTP calls with an in-process handler. It checks PKCE, callback rejection, the exact scope, name selection, field filtering, request throttling, logout and cancellation. It also checks app navigation, mini mode and both file export types.
