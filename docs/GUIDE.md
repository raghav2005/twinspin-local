# Twinspin field guide

Start with Demo, then [choose your Spotify source](LOCAL.md#spotify) and connect Apple Music on your host. With an imported Spotify copy, complete the Spotify side using the checklist. The default merges both collections. If Apple has A and B and Spotify has B and C, both should end up with A, B and C after you approve the available matches. Existing favorites and likes stay put. Ordinary library songs remain separate. Never paste credentials into a public issue.

## 0.3.0 · Profiles and playlist controls

Choose Profiles & sync rules on Sync or Schedule. Save a named set of rules, select individual playlists, pair different names by ID and override direction by category or pair. Link both sides to follow renames. Select Only sync selected playlists to exclude future lists. Load a profile before saving your schedule. Profiles are local and grouped by demo or live mode.

Search the destination catalog on a preview row. Confirming a manual choice saves its mapping on this computer. Changing accounts resets remembered matches. Live auto-add holds new lists, public or unknown visibility lists and runs above 50 eligible additions for review by default. Change those settings separately from the manual preview. The isolated demo is exempt from live limits.

## 0.4.0 · Artists, filters and offline listening

Reconnect Spotify to grant artist follow access. Artist matches need review. Apple favorite albums can be saved on Spotify. If Apple omits favorite flags, outbound coverage may be incomplete. Keep Albums off to export only favorite albums. Release formats use available metadata and title hints. Date filters use available addition dates, in UTC, and skip unknown dates. Exclusions match whole artist credits or titles, one per line.

Enable Prepare offline favorites, preview and approve. In Apple Music and Spotify Premium, open Twinspin · Offline favorites and select Download on every device. Streaming subscriptions and space are required. On macOS the local app can also request that Music download this playlist. Protected audio stays inside the music apps. A named smart list also collects the filtered union of favorites on both sides. These lists only grow, regardless of the main direction. New playlists can inherit descriptions and an optional Apple-to-Spotify JPEG cover when you own the artwork. Existing names, artwork and visibility stay intact. Provider APIs do not offer symmetric cover editing.

## 0.5.0 · Conflict choices and verification

Keep Merge again to preserve the union. Respect removal suppresses an addition previously seen on its destination. Ask before restoring puts that conflict in review. This uses observed membership and accepted additions, so temporary provider omissions can also appear as conflicts. Nothing is deleted.

Strict matching requires review without matching codes. Edition preferences rank available suggestions and preserve exact-code priority. Incremental matching refreshes library membership while caching successful catalog responses for a day. Turn it off for a fresh catalog search. Safe reads retry transient failures. Following an interrupted write, resume with a new preview so only missing items are proposed. History shows how many accepted changes a follow-up read confirmed. Some provider changes take time.

## 0.6.0 · Schedules, Shortcuts and Docker

On Schedule, change Save as to create a separate job, then enable it. A clock time overrides intervals. The worker uses local time. Startup and wake triggers are additional runs. A gap over 90 seconds counts as wake. Automatic runs wait through quiet hours. Manual Run now bypasses quiet hours. The approval inbox keeps the latest pending results for each job. Review now rescans before approval. Enable macOS notifications to request local alerts including expiring credentials.

For Apple Shortcuts, create a key in Schedule on the host. In Get Contents of URL use POST to http://127.0.0.1:4783/api/shortcut/run with a JSON text field named name set to Main or another saved job. Set Authorization to Bearer followed by a space and the key. On iPhone use the private HTTPS listener in the setup guide. The key can trigger enabled jobs only. Revoke it in Schedule.

For Docker, clone this tag and run `docker compose up -d --build` then `docker compose exec twinspin node runtime/cli.js pair`. Visit the usual local URL. The named volume holds private state. Bind only to loopback, or forward it via an SSH tunnel. Set TZ before starting for local time. Desktop notifications require a native Mac worker. Stop with `docker compose down` and keep the volume.

## 0.6.1 · Container startup

CI now waits for the container to accept requests before testing the landing page and pairing command.

## 0.7.0 · Library backups and your year in music

Library compares each collection, including two selected playlists. Overlap uses recording or release codes, falling back to normalized artist and title. Compare & back up takes an encrypted snapshot. Scans also capture their selected categories. The last eight snapshots share a local retention limit. Export to CSV or JSON before they rotate. Treat these files as private. Import Twinspin rows to preview missing items on the original services. Restore rechecks the catalog and only adds approved matches. Empty playlists, exact ordering and original timestamps are outside the row export. History lists selected and pending items. Check confirmed counts separately. Unavailable items remain visible for retry on the next scan.

Your year in music combines personal exports entirely in browser memory. Request streaming history from Spotify’s account privacy page and Apple Music play activity from privacy.apple.com. Unzip first. Select multiple Spotify JSON and Apple CSV files if needed. The parser accepts Spotify extended and basic history and Apple rows containing Event Start Timestamp, Song Name or Track Description, and Play Duration Milliseconds. A normalized CSV can use timestamp,title,artist,album,ms. Only positive timed events with a title count. Duplicate rows on one service count once. Rankings use duration by UTC calendar year. This independent recap can differ from Wrapped and Replay. Download the summary as JSON or leave the page to discard the imported data.

## 0.8.0 · Mac menu bar and iPhone pairing

Download the DMG matching your Mac architecture. Drag Twinspin to Applications and open it. Use Pair browser in the menu bar to get a temporary code. Main is the default saved schedule. The Mac app includes a standalone Node runtime. Its vault is under ~/Library/Application Support/Twinspin Local/twinspin-local with the encryption key in your login Keychain. Keep the key and the directory together across updates. The portable edition uses separate data. Stop the other worker before switching editions. These builds are ad-hoc signed without Apple notarization. A portable installation remains available if macOS blocks the app.

Open Accounts for guided setup, theme selection and on-demand GitHub update checks. Review shows artwork where available. To pair an iPhone, configure the private HTTPS listener first, then show the one-time QR code on the host and scan it with Camera. The pairing secret is in a URL fragment that is cleared when the pairing form opens. Keep it private. For the Mac bundle, use the data directory above for lan.json. To generate your developer token without a separate Node installation use the bundled Resources/node and Resources/scripts/apple-token.mjs inside Twinspin.app/Contents with the arguments in the local guide.

## 0.9.0 · Ordered copies, playlist mixes and optional removal review

Under Library, take or open a playlist snapshot. Copy, merge or split playlists creates a private ordered copy on the other service. Choose source lists in playback order. A split size of zero keeps one list. Repeat handling is explicit. Review may skip unavailable tracks, and existing playlists cannot be overwritten.

Sync, profiles, schedules and Shortcuts always remain additive. Advanced removal review starts unchecked and is host-only. Managed comparison checks previously shared likes or albums against both current libraries. Apple-side changes are manual. To mirror Apple favorites or albums to Spotify, first approve an Apple-to-Spotify addition run and then inspect extra Spotify saves against a fresh read. Undo lists saves from the most recent eligible Spotify run. The host checks every selected ID again, takes a snapshot and pauses schedules before sending a single request for up to 40 Spotify removals. A five-minute, single-use confirmation is bound to the paired browser. No audio or playlists are deleted. A future default merge can bring removed saves back. Provider delays may cause false differences. Inspect each item.

## 1.0.0 · Two-way favorites, offline listening and local recap

Choose Merge favorites & prepare downloads to preview the union of likes and favorites plus private offline playlists. Existing items stay. Scheduled and manual sync remain additive. In Library, the Mac host can request a playlist download from Music. Spotify Premium and iPhone downloads use each app’s own controls.

Also included are automatic pairing across observed playlist renames, optional owner-approved cover transfer to new Spotify playlists, a persistent list of unavailable items, cross-catalog checks, per-group progress estimates and a sample year in music. Import your personal streaming histories for a combined recap based on listening time.

The automated checks use demo accounts, simulated providers and browser tests. Real-account transfers, native permissions and physical-device downloads still require verification. The Apple silicon DMG is ad-hoc signed without notarization. See the setup and testing guides.

## 1.1.0 · Spotify Free and Premium setup

Accounts now asks whether you have Spotify Premium. Premium users keep the existing setup. Free listeners invited to a trusted Spotify Personal app can sign in with their own account for live two-way sync and schedules.

Without an invitation, choose **Import my data** and open your Spotify Account Data JSON files. Inspect liked songs, albums, artists and playlists locally, review Apple Music additions and download a Spotify checklist with direct search links. For bulk transfers, the app explains Spotify’s optional mobile import. A file is a saved copy. Import a fresh export to update it. Scheduled comparisons in file mode are preview only, and Spotify changes require manual action.

The default still merges both libraries without removing anything. Spotify Free prepares offline favorites in Apple Music only. Spotify music downloads require Premium. The [setup guide](https://github.com/raghav2005/twinspin-local/blob/v1.1.0/docs/LOCAL.md#spotify) covers both Free routes and their limits.

The portable ZIP requires Node 22.12 or later. The Apple silicon DMG bundles Node and is ad-hoc signed without notarization. Test coverage uses synthetic libraries and simulated provider responses.

## 1.2.0 · Local sign-in and Spotify Business review

Twinspin now offers three Spotify paths. **Standard sign-in is disabled in this build.** It needs Spotify Business approval and a future configured release. Advanced connects your authorized developer app. Import my data works without a developer app. A Free listener without an invitation still needs fresh exports and manual changes on Spotify.

Live sign-in uses a host-generated PKCE challenge, a check of actual Spotify access and separate choices for artist follows and cover uploads. Renew connections created in this version with the same Spotify account to keep profiles and schedules. Disconnecting Spotify erases the linked local history, profiles, jobs, snapshots and matches. Export important backups first. Sync remains additive by default.

Read the [privacy notice](https://github.com/raghav2005/twinspin-local/blob/v1.2.0/PRIVACY.md), [user terms](https://github.com/raghav2005/twinspin-local/blob/v1.2.0/TERMS.md) and [upgrade guide](https://github.com/raghav2005/twinspin-local/blob/v1.2.0/docs/LOCAL.md#upgrading-to-120) before installing.

- **Twinspin-v1.2.0-arm64.dmg** includes the Apple silicon app and Node. It is ad-hoc signed without notarization.
- **twinspin-local-v1.2.0.zip** is the portable application for Node 22.12 or later.
- **twinspin-spotify-review-v1.2.0.zip** contains the [application materials](https://github.com/raghav2005/twinspin-local/blob/v1.2.0/docs/spotify/README.md), eight screenshots and a demo recording. No submission has been made. Each archive has a separate SHA-256 checksum.

Automated verification uses isolated test workers and simulated provider responses. The included walkthrough shows the demo. Live eligibility, real library writes and device downloads require separate authorized checks.

## 1.3.0 · Local desktop preview and more import formats

Open **Connect accounts** and select either Spotify plan to try **Spicetify** with sample music. Preview both directions, merge four exact matches, verify the result and simulate going offline. The local connector checks availability and capabilities before each operation.

**Live Spicetify access remains unavailable.** No extension is installed and no request has been sent. The [permission inquiry](https://github.com/raghav2005/twinspin-local/blob/v1.3.0/docs/spotify/SPICETIFY-REQUEST.md) explains the proposed scope.

Import existing Data Porter music JSON or Exportify track and album CSVs. Review file roles and counts before saving. Imports remain read-only on Spotify and preview-only for schedules. Live sign-in rules are unchanged. Removals remain off by default.

Download **Twinspin-v1.3.0-arm64.dmg** for Apple silicon (ad-hoc signed without notarization), **twinspin-local-v1.3.0.zip** for Node 22.12+ or **twinspin-spotify-review-v1.3.0.zip** for documentation, the unsent permission request and demo evidence. Each download has a SHA-256 file.

Verification uses isolated workers and simulated music providers. Live account access, physical iPhone operation and device downloads require separate checks.

[Installation and upgrades](https://github.com/raghav2005/twinspin-local/blob/v1.3.0/docs/LOCAL.md) · [Guide](https://github.com/raghav2005/twinspin-local/blob/v1.3.0/docs/GUIDE.md) · [Credits](https://github.com/raghav2005/twinspin-local/blob/v1.3.0/CREDITS.md)

## 1.4.0 · Local change detection, reconnection and safer recording matches

Enable **Schedule → Watch for library changes** on a demo or authorized live job. Local additions queue a fresh comparison. Outside edits are detected by reading selected libraries approximately every 15 minutes while the worker is awake. **Add a demo like** lets you observe the queue without a real account. Watch is off by default and imported copies remain preview-only.

The encrypted queue groups bursts, recovers pending checks after restart and retries transient reads with bounded delays. Uncertain writes pause scheduling. Conflicting editions and duplicate recording identifiers are held for review. The default two-way merge preserves existing saves. [Read the watch and recovery guide](https://github.com/raghav2005/twinspin-local/blob/v1.4.0/docs/WATCH.md).

**Spicetify remains a local simulation** under either Spotify plan. The [draft request](https://github.com/raghav2005/twinspin-local/blob/v1.4.0/docs/spotify/SPICETIFY-REQUEST.md) is ready for the maintainer. No permission has been granted or message sent.

Download **Twinspin-v1.4.0-arm64.dmg** for Apple silicon (ad-hoc signed without notarization), **twinspin-local-v1.4.0.zip** for Node 22.12+ or **twinspin-spotify-review-v1.4.0.zip** for documentation, the unsent permission request and demo evidence. Each download has a SHA-256 file.

Verification uses isolated workers and simulated music providers. Live account access, physical iPhone operation and device downloads require separate checks.

[Installation and upgrades](https://github.com/raghav2005/twinspin-local/blob/v1.4.0/docs/LOCAL.md) · [Guide](https://github.com/raghav2005/twinspin-local/blob/v1.4.0/docs/GUIDE.md) · [Credits](https://github.com/raghav2005/twinspin-local/blob/v1.4.0/CREDITS.md)
