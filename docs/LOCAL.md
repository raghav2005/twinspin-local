# Local installation and operation

[Back to the README](../README.md) · [Architecture and maintenance](ARCHITECTURE.md)

## Choose a local edition

The Apple silicon DMG includes a menu bar launcher and Node. Open the disk image, drag Twinspin to Applications, launch it and choose **Pair browser** from the menu bar. macOS may block ad-hoc signed builds without notarization. You can use the portable release or build the source locally instead. The Mac app has its own data folder at `~/Library/Application Support/Twinspin Local/twinspin-local/`. Use this folder for the Mac app’s lan.json. Its encryption key is stored in the login Keychain. Quit the other edition before switching. Each edition requires its own account sign-in.

For Docker, use the source checkout and the [Compose instructions](GUIDE.md#060--schedules-shortcuts-and-docker). The worker should be reachable only over loopback or the optional private HTTPS endpoint. No online Twinspin service runs in GitHub Actions.

## Check and start the download

Download the versioned application ZIP and its adjacent checksum from [GitHub Releases](https://github.com/raghav2005/twinspin-local/releases). On macOS, verify both files from their download folder before unpacking.

```sh
shasum -a 256 -c twinspin-local-v1.1.0.zip.sha256
unzip twinspin-local-v1.1.0.zip
cd twinspin-local-v1.1.0
npm start
```

Use Node 22.12 or newer. Linux users can use `sha256sum -c`. The ZIP includes the interface and service. The source checkout requires `npm ci` and `npm run build` first. Keep one worker per OS user.

Open [Twinspin](http://127.0.0.1:4783/) and paste the printed code. Each code is valid once for ten minutes. Running `npm run pair` creates a fresh code and invalidates the previous unused one. Use a separate terminal when the foreground worker is running. A paired browser can read metadata, approve additions and control the schedule. Only pair devices you trust.

## Connect your own accounts

Choose a Spotify source and authorize Apple Music in a browser on the host. The iPhone interface uses the host's paired accounts. First try a small, one-way preview and approve one familiar item. Check it in the destination music app before enabling automatic additions.

### Spotify

Open **Connect accounts** on the computer and answer **Do you have Spotify Premium?** The choice adjusts setup and offline guidance. Spotify decides which operations your authorization allows. Existing connections keep working. You can change a connected account’s plan under Accounts. To change between a file and a live connection, export important backups first and choose **Remove import** or **Disconnect**.

### Spotify Free without an invitation

1. Choose **No, Spotify Free → Import my data**. Request **Account data** in [Spotify privacy settings](https://www.spotify.com/account/privacy/). Spotify prepares the package separately. See [what the download contains](https://support.spotify.com/article/understanding-your-data/).
2. Unzip it on the host. Choose **YourLibrary.json** and all relevant **Playlist** JSON files together, such as Playlist1.json and Playlist2.json. Use one export at a time. The picker accepts up to 100 files, 25 MB combined and 100,000 entries. Leave out identity, payment and search records. Use streaming history separately in **Library → Your year in music**.
3. Check the counts. **Browse music & export CSV** lets you inspect the files before saving. Choose **Import Spotify data** to save music metadata in the local encrypted vault. The original download stays on your computer. The worker receives the selected JSON over loopback and retains only supported fields. Paired devices can view imported music. Only import playlists you have permission to copy. The files may include saved playlists as well as your own.
4. Authorize Apple Music as described below and choose **Use my libraries → Preview sync**. Liked songs, saved albums, artists and playlist songs are available when supplied. Twinspin skips local tracks and podcast entries. Files can lack recording IDs, explicit flags, versions, dates and ownership information. Title and artist comparisons can combine different editions. Check the proposed Apple catalog matches, especially when an album has multiple versions. Date filters skip undated items. Confirm only the additions you want.
5. **In Spotify** lists actions for the other direction. Open the links to like songs, save albums, follow artists or add tracks to the named playlists. **Download Spotify checklist** saves a local CSV with the actions and links. These items never count as confirmed Spotify writes. For a batch transfer, Spotify’s [optional mobile importer](https://support.spotify.com/article/importing-your-playlists-to-spotify/) can take Apple Music tracks or playlists through **Your Library → Import your music from other apps** where available. This is a separate TuneMyMusic authorization outside Twinspin. Check editions and Liked Songs afterwards.
6. Use **Accounts → Refresh Spotify files** with a fresh, complete set to reflect new saves. The date shown is when you imported the copy. The data can be older. Omitted collections are unknown, so verify Spotify before acting on the checklist. **Replace Spotify import** replaces the entire local copy. Replacing or removing it pauses live schedules, clears live snapshots, remembered matches and pending reviews, and revokes the Shortcut key. Export important backups first. Neither action removes music from either service.
7. Schedules and Shortcuts can compare your last import with current Apple Music. They cannot refresh Spotify, automatically apply changes or request removals in file mode. Spotify-side catalog lookup, automatic playlist edits and cover uploads require live access. Apple Music download preparation remains available. [Spotify Free only permits podcast downloads](https://support.spotify.com/article/listen-offline/).

### Spotify Free with an invitation

Choose **No, Spotify Free → Use an invited app**. Under [Spotify’s Personal access rules](https://developer.spotify.com/personal/documentation/web-api/tutorials/building-with-ai), the app owner needs Premium. A Free listener can authorize library access if invited. The owner must add your account in their app dashboard, enable the Web API and register the exact loopback URI below. Use their public client ID only with permission. Sign in using your own Spotify account. Never share passwords, access tokens or client secrets. Personal apps have a [small user limit](https://developer.spotify.com/personal/documentation/web-api/concepts/access-tiers). If you lose access, disconnect and use the file route.

### Spotify Premium and live app configuration

1. Choose **Yes, Premium** and create a Personal Web API app in the [Spotify Dashboard](https://developer.spotify.com/dashboard). For invited access, the app owner completes the registration and you complete the sign-in.
2. Register `http://127.0.0.1:4783/` as the redirect URI. Include the final slash. Spotify's [redirect rules](https://developer.spotify.com/personal/documentation/web-api/concepts/redirect_uri) require an explicit loopback address. Use the exact URI shown under **Connect accounts** when using a different port.
3. Allow `ugc-image-upload` for optional custom covers, `user-follow-read`, `user-follow-modify`, `user-library-read`, `user-library-modify`, `playlist-read-private`, `playlist-modify-private` and `playlist-modify-public` if prompted. Public write scope allows appending to your existing public lists.
4. Paste the client ID into Twinspin and click **Connect Spotify**. Complete consent in the same browser. The service handles PKCE exchange and refresh. Keep your client secret private.

### Apple Music

1. Enable Sync Library and check your Apple Music subscription. Use your [Apple Developer account](https://developer.apple.com/help/account/capabilities/create-a-media-identifier-and-private-key) to create a MusicKit media ID and a Media Services key. Save the downloaded private key outside the repository and release folder.
2. In the Twinspin folder, substitute the ten-character Team ID, ten-character Key ID and absolute path to the key. The developer token origin has **no** trailing slash.

   ```sh
   npm run apple-token -- TEAM_ID KEY_ID "/path/to/AuthKey.p8" http://127.0.0.1:4783
   ```

3. The helper signs a [developer token](https://developer.apple.com/documentation/applemusicapi/generating-developer-tokens) locally for 90 days. On macOS it copies the token to the clipboard. Elsewhere it prints the token. Keep the token private. Paste only the signed token in **Accounts**, then choose **Prepare Apple Music** and **Sign in with Apple Music**. Allow the Apple authorization window.
4. Select **Use my libraries**. The token expiry date appears under Accounts. To renew, disconnect Apple, sign a new token, reconnect and re-enable your live schedule. Revoked user access also requires reconnection.

## Background service

The scheduler runs inside the local Node process. You may close all browsers. Use **Schedule → Run now** to check saved settings and **History** to see outcomes. A preview records counts and pending items in the inbox. The review button re-reads current libraries so an older scan cannot be silently applied. The demo uses in-memory libraries that reset on worker restart. Its schedule and summary history persist.

Stop a foreground process before installing the login service. Run these commands as the desktop user without sudo.

```sh
npm run service:install
npm run pair
```

macOS uses a per-user launch agent named `io.github.twinspin-local`. Linux uses `twinspin-local.service` under the user's systemd manager. The installer copies the built app under the data folder and records the current Node executable path. Use a stable Node installation. This service normally runs during a signed-in session. On other systems, keep `npm start` running or use your operating system's login tasks with `node /absolute/path/to/runtime/cli.js daemon`. Run the pairing command from the application folder.

To upgrade, pause sync and wait for the current run to finish. Run `npm run service:remove` from the old folder. Download and verify the new release, then run `npm run service:install` from its extracted folder and re-enable the schedule. Reinstall after changing Node paths. For foreground use, stop the old process, then start the new release. Removal leaves credentials and settings intact.

For development, `TWINSPIN_PORT` changes the loopback port and `TWINSPIN_HOME` selects a parent folder for isolated data. Use the same variables for pairing. Login service installation uses default paths and port. Change both provider origins before using a different port.

## iPhone on a private network

The computer runs every sync. An iPhone can use Safari to reach it on the same private network. For changes to appear in the Apple Music and Spotify apps alone, no phone configuration is needed.

1. Connect both music accounts on the computer. Reserve a private IPv4 address for the computer on your network.
2. Provide a TLS certificate whose subject alternative name includes that exact IP, trusted by your iPhone. Use an existing trusted private certificate or follow the [mkcert local certificate guide](https://github.com/FiloSottile/mkcert#mobile-devices) and [Apple's certificate trust instructions](https://support.apple.com/en-us/102390). Only trust a certificate authority you control. Never transfer its private key or bypass a certificate warning.
3. Create `~/.local/share/twinspin-local/lan.json` using the actual host IP and absolute paths to the certificate and server key. Keep the key outside the repo and readable only by your OS user.

   ```json
   {
     "ip": "192.168.1.20",
     "port": 4784,
     "cert": "/absolute/path/to/server.pem",
     "key": "/absolute/path/to/server-key.pem"
   }
   ```

4. Restart the worker. For a login service, remove and reinstall it as described above. On the same Wi-Fi, open `https://192.168.1.20:4784/` using your configured address. On the host, choose **Accounts → Paired browsers and iPhone access → Show one-time iPhone QR code**, or generate a fresh code with `npm run pair`. Open Safari's Share menu and choose **Add to Home Screen** if desired. Pair inside the installed interface if it uses separate browser storage.
5. Keep the listener private. Never forward the port through your router or expose it through a public tunnel. To disable phone access, remove the LAN configuration, restart the worker and sign out all browsers from the host if appropriate.

## Data and privacy

The portable edition stores local state in `~/.local/share/twinspin-local/`. The encrypted state includes imported Spotify metadata if you use files, provider tokens, hashed browser sessions, profiles, schedules, inbox, matching decisions, retry data, up to eight snapshots and 50 detailed run records. The encryption key is in `device.key` alongside `state.enc`. Both are required for recovery. POSIX permissions restrict access to the current user. Full disk encryption and private backups are recommended. Never attach these files to issues. Manual previews expire in memory. Snapshots and history persist in the encrypted vault. Exports you save are plain files. Recap imports stay inside the current browser page. Enabling cover copying contacts Apple’s artwork CDN and Spotify. The manual update check contacts GitHub. The local service sends metadata to the selected providers for catalog matching and additions.

Browser pairing lasts 30 days. A new pairing beyond ten sessions evicts the oldest. Sign out from **Accounts → Paired browsers and iPhone access**. Signing out leaves the schedule running. Account changes pause live scheduling and clear live snapshots, cached matches, pending live items and the Shortcut key. Export anything important before changing accounts. Disconnecting a provider removes its local token. Revoke outstanding grants in Apple and Spotify settings if needed. MusicKit may remember consent independently.

For a complete uninstall, pause, disconnect both services, sign out all browsers, remove the login service or stop the process, then delete the Twinspin data folder and downloaded app if no longer needed. This erases local history and credentials. It does not undo prior transfers.

## Troubleshooting

- **No matching preview** means the preview expired, another browser replaced it or a background write invalidated it. Run a fresh comparison. A preview lasts up to 30 minutes.
- **A run stopped** means earlier batches may have succeeded. Wait for the providers to settle and check each destination. Authentication failures or uncertain writes pause the schedule. Reconnect if necessary and review before resuming.
- **Missing favorites** can occur when Apple exposes neither favorite flags nor the read-only Favorite Songs or Favourite Songs playlist. Twinspin warns and skips exporting ordinary Apple songs in that case. Local recordings and unavailable editions remain outside the automatic selection.
- **Rate limited** means the provider has temporarily capped requests. Use fewer categories and longer intervals. Short read throttles are retried once. Writes never replay automatically within a failed run.
- **An existing worker** may already be running at login. Open the local URL and use `npm run pair`. If the page is unreachable, check the service and stop any existing worker before starting another.
