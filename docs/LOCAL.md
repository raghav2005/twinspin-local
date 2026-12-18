# Local installation and operation

[Back to the README](../README.md) · [Architecture and maintenance](ARCHITECTURE.md)

Read the [privacy notice](../PRIVACY.md) and [user terms](../TERMS.md) before installing or signing in. These are available locally on the pairing and live sign-in screens. This release needs no hosted Twinspin service.

## Upgrading Twinspin

<a id="upgrading-to-120"></a>

Version 1.4.0 reads the existing vault without conversion. Existing schedules keep their settings and library watching starts off. The v1.3.0 release added a host-only [desktop simulation and JSON/CSV imports](CONNECTORS.md). No extra installation is needed.

1. Export important backups. Pause live jobs, stop the foreground worker or quit the menu app. For a login service, follow [service management](#background-service). Use the same OS account and edition to retain the current vault.
2. Verify the new download and replace the application files only. Keep the data folder and key. Switching from portable to the Mac app creates a separate vault. Start the worker and reload old browser tabs, including a paired iPhone.
3. Existing OAuth credentials still work. Sign-ins created before 1.2.0 have no identity hash, so same-account renewal is unavailable until a new connection is made. A pending older sign-in cannot be completed after restarting the worker. Start it again in Accounts.
4. For new connections, enable artist follows or image uploads only if you will use those features. Test a small manual preview before re-enabling schedules. A saved profile with a missing permission will need editing.
5. To renew a new connection, open **Accounts → Renew Spotify access** on the computer. Read the terms, authorize the transfer and choose **Continue to Spotify**. Use the same account. The worker rejects another identity and preserves the prior session on failure. Existing jobs retain their state, so review paused jobs before resuming. If Spotify revoked access, renew or disconnect as appropriate.
6. To change account, client or permission set, save important exports and choose **Disconnect**. Confirm only if you want to erase the local live history, profiles, schedules, snapshots, cached matches, inbox and Shortcut key. Music in both services and demo data stay in place. Remove the app at [Spotify account access](https://www.spotify.com/account/apps/) as well if you want to revoke the grant. Removing an imported source has the same local cleanup effect.

## Choose a local edition

The Apple silicon DMG includes a menu bar launcher and Node. Open the disk image, drag Twinspin to Applications, launch it and choose **Pair browser** from the menu bar. macOS may block ad-hoc signed builds without notarization. You can use the portable release or build the source locally instead. The Mac app has its own data folder at `~/Library/Application Support/Twinspin Local/twinspin-local/`. Use this folder for the Mac app’s lan.json. Its encryption key is stored in the login Keychain. Quit the other edition before switching. Each edition requires its own account sign-in.

For Docker, use the source checkout and the [Compose instructions](GUIDE.md#060--schedules-shortcuts-and-docker). The worker should be reachable only over loopback or the optional private HTTPS endpoint. No online Twinspin service runs in GitHub Actions.

## Check and start the download

Download the versioned application ZIP and its adjacent checksum from [GitHub Releases](https://github.com/raghav2005/twinspin-local/releases). On macOS, verify both files from their download folder before unpacking.

```sh
shasum -a 256 -c twinspin-local-v1.4.0.zip.sha256
unzip twinspin-local-v1.4.0.zip
cd twinspin-local-v1.4.0
npm start
```

Use Node 22.12 or newer. Linux users can use `sha256sum -c`. The ZIP includes the interface and service. The source checkout requires `npm ci` and `npm run build` first. Keep one worker per OS user.

Open [Twinspin](http://127.0.0.1:4783/) and paste the printed code. Each code is valid once for ten minutes. Running `npm run pair` creates a fresh code and invalidates the previous unused one. Use a separate terminal when the foreground worker is running. A paired browser can read metadata, approve additions and control the schedule. Only pair devices you trust.

## Connect your own accounts

Choose a Spotify source and authorize Apple Music in a browser on the host. The iPhone interface uses the host's paired accounts. First try a small, one-way preview and approve one familiar item. Check it in the destination music app before enabling automatic additions.

### Spotify

Open **Connect accounts** on the computer and answer **Do you have Spotify Premium?** The choice adjusts setup and offline guidance. Spotify decides which operations your authorization allows. Existing connections keep working. You can change a connected account’s plan under Accounts. To change between a file and a live connection, export important backups first and choose **Remove import** or **Disconnect**.

### Spicetify and third-party backups

Choose **Spicetify** for a local sample merge on either plan. For existing Data Porter JSON or Exportify CSV files choose **Import my data**. See [supported fields, filename rules and preview limitations](CONNECTORS.md).

### Standard sign-in

This option is intentionally unavailable in the current public release. A Spotify Business approval and a new build are required. There is no invitation-free live connection in this version. If an approved release becomes available, verify the operator and contact shown in Accounts, then choose Standard and follow the live authorization steps. Standard is intended to store only the operational records needed for scheduling and to keep detailed reviews in worker memory. Export any needed snapshot promptly.

### Authorize a live connection

With Advanced, use a public client ID that you are authorized to use. Check **Read and follow artists** if you intend to transfer artist follows. Check **Upload covers** only if you need custom images and have the rights. You must separately request cover copying under Profiles & sync rules. Library and playlist access includes edits to existing public playlists. Inspect the permissions on Spotify’s consent page.

Read the two local notices, agree to the user terms and authorize metadata transfers. Continue to Spotify in this browser. Twinspin checks actual API access before showing Connected. The token exchange takes place only on the host. No client secret is required. Granting access does not enable automatic writes.

### Spotify Free without an invitation

1. Choose **No, Spotify Free → Import my data**. Request **Account data** in [Spotify privacy settings](https://www.spotify.com/account/privacy/). Spotify prepares the package separately. See [what the download contains](https://support.spotify.com/article/understanding-your-data/).
2. Unzip it on the host. Choose **YourLibrary.json** and all relevant **Playlist** JSON files together, such as Playlist1.json and Playlist2.json. Use one export at a time. The picker accepts up to 100 files, 25 MB combined and 100,000 entries. Leave out identity, payment and search records. Use streaming history separately in **Library → Your year in music**.
3. Check the counts. **Browse music & export CSV** lets you inspect the files before saving. Choose **Import Spotify data** to save music metadata in the local encrypted vault. The original download stays on your computer. The worker receives the selected music collections over loopback and retains only supported fields. Paired devices can view imported music. Only import playlists you have permission to copy. The files may include saved playlists as well as your own.
4. Authorize Apple Music as described below and choose **Use my libraries → Preview sync**. Liked songs, saved albums, artists and playlist songs are available when supplied. Twinspin skips local tracks and podcast entries. Files can lack recording IDs, explicit flags, versions, dates and ownership information. Title and artist comparisons can combine different editions. Check the proposed Apple catalog matches, especially when an album has multiple versions. Date filters skip undated items. Confirm only the additions you want.
5. **In Spotify** lists actions for the other direction. Open the links to like songs, save albums, follow artists or add tracks to the named playlists. **Download Spotify checklist** saves a local CSV with the actions and links. These items never count as confirmed Spotify writes. For a batch transfer, Spotify’s [optional mobile importer](https://support.spotify.com/article/importing-your-playlists-to-spotify/) can take Apple Music tracks or playlists through **Your Library → Import your music from other apps** where available. This is a separate TuneMyMusic authorization outside Twinspin. Check editions and Liked Songs afterwards.
6. Use **Accounts → Refresh Spotify files** with a fresh, complete set to reflect new saves. The date shown is when you imported the copy. The data can be older. Omitted collections are unknown, so verify Spotify before acting on the checklist. **Replace Spotify import** replaces the entire local copy. Replacing or removing it pauses live schedules, clears live snapshots, remembered matches and pending reviews, and revokes the Shortcut key. Export important backups first. Neither action removes music from either service.
7. Schedules and Shortcuts can compare your last import with current Apple Music. They cannot refresh Spotify, automatically apply changes or request removals in file mode. Spotify-side catalog lookup, automatic playlist edits and cover uploads require live access. Apple Music download preparation remains available. [Spotify Free only permits podcast downloads](https://support.spotify.com/article/listen-offline/).

### Spotify Free with an invitation

Choose **No, Spotify Free → Advanced sign-in**. Under [Spotify’s Personal access rules](https://developer.spotify.com/personal/documentation/web-api/tutorials/building-with-ai), the app owner needs Premium. A Free listener can authorize library access if invited. The owner must add your account in their app dashboard, enable the Web API and register the exact loopback URI below. Use their public client ID only with permission. Sign in using your own Spotify account. Never share passwords, access tokens or client secrets. Personal apps have a [small user limit](https://developer.spotify.com/personal/documentation/web-api/concepts/access-tiers). If you lose access, disconnect and use the file route.

### Spotify Premium and live app configuration

1. Choose **Yes, Premium → Advanced sign-in** and create a Personal Web API app in the [Spotify Dashboard](https://developer.spotify.com/dashboard). For invited access, the app owner completes the registration and you complete the sign-in.
2. Register `http://127.0.0.1:4783/` as the redirect URI. Include the final slash. Spotify's [redirect rules](https://developer.spotify.com/personal/documentation/web-api/concepts/redirect_uri) require an explicit loopback address. Use the exact URI shown under **Connect accounts** when using a different port.
3. Allow `user-library-read`, `user-library-modify`, `playlist-read-private`, `playlist-modify-private` and `playlist-modify-public`. If selected, artists require `user-follow-read` and `user-follow-modify`. Custom covers require `ugc-image-upload`. Public write scope allows appending to your existing public lists.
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

## Watch for changes

Open **Schedule**, select a saved demo or live job and enable **Watch for library changes**. Save the schedule. The first idle check sets a baseline. Use Run now for an immediate comparison. A host-only sample like tests the local event queue in demo mode. Remote edits are checked about every 15 minutes. [Timing, limits and recovery](WATCH.md) explains how to handle retries and unconfirmed writes. Pause a watch to cancel its queued comparison. Check History and verify both libraries before re-enabling a paused job.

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

- **Standard unavailable** is expected in this build. Choose Advanced if eligible or use files. A Spotify Premium subscription by itself does not activate Standard.
- **Sign-in could not be verified** means the worker restarted, another login replaced the attempt, the initiating browser changed or ten minutes passed. Return to the paired host page and start again. Never paste an authorization URL or code into an issue.
- **Spotify denied access** can mean a missing invitation, an inactive app owner subscription, revoked access or missing scope. Check the registration and consent screen, then try again. OAuth redirection alone does not prove API access.
- **Different Spotify account** means renewal protected the existing library. Choose the original identity on Spotify’s page. To change users deliberately, export what you need and disconnect first.
- **Artist or cover access missing** means the feature was not selected at sign-in. Remove the feature from the rules or reconnect with that permission after backing up live records.

- **No matching preview** means the preview expired, another browser replaced it or a background write invalidated it. Run a fresh comparison. A preview lasts up to 30 minutes.
- **A run stopped** means earlier batches may have succeeded. Wait for the providers to settle and check each destination. Authentication failures or uncertain writes pause the schedule. Reconnect if necessary and review before resuming.
- **Missing favorites** can occur when Apple exposes neither favorite flags nor the read-only Favorite Songs or Favourite Songs playlist. Twinspin warns and skips exporting ordinary Apple songs in that case. Local recordings and unavailable editions remain outside the automatic selection.
- **Rate limited** means the provider has temporarily capped requests. Use fewer categories and longer intervals. Short read throttles are retried once. Writes never replay automatically within a failed run.
- **An existing worker** may already be running at login. Open the local URL and use `npm run pair`. If the page is unreachable, check the service and stop any existing worker before starting another.
