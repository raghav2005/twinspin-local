# Twinspin Local

[Privacy notice](PRIVACY.md) · [User terms](TERMS.md) · [Security](SECURITY.md) · [Spotify Business application](docs/spotify/README.md)

[Download the latest release](https://github.com/raghav2005/twinspin-local/releases/latest) · [Setup & troubleshooting](docs/LOCAL.md) · [Architecture](docs/ARCHITECTURE.md) · [MIT license](LICENSE)

Sync your own Apple Music and Spotify libraries from one computer. Twinspin runs a local web interface and a background worker. Use a browser on the host, or pair an iPhone on your private network. Each installation holds its own tokens. No Twinspin cloud account, hosted dashboard or remote scheduler is required. Online access is still needed for live sign-in, searches and transfers.

**v1.4.0 status** · Standard sign-in is implemented but disabled. Spotify has not approved a shared Twinspin client. Advanced sign-in and file import work today under the conditions below. The application pack is ready for an eligible organization to complete and submit.

[Watch the demo](docs/spotify/evidence/demo.webm) · [See the ten review screens](docs/spotify/REVIEW.md#captured-evidence) · [Compare the connection methods](#choose-your-spotify-plan)

![Twinspin’s local two-way library preview with sample data](docs/spotify/evidence/01-home.png)

## New in v1.4.0

Opt into [Watch for library changes](docs/WATCH.md) on a demo or authorized live schedule. Twinspin groups local changes for 30 seconds and checks for outside edits about every 15 minutes. Pending comparisons survive restart. Transient reads retry with increasing delays. Interrupted writes pause syncing. Conflicting editions and shared identifiers wait for review.

Try **Schedule → Demo libraries → Watch for library changes → Enable schedule → Add a demo like**. Leave **Preview only** selected and check the inbox after about 45 seconds. The computer must be awake. The app does not need a browser tab left open.

## Desktop connector preview

Try the two-way merge with sample data without signing in or installing an extension. Read the [simulation and import guide](docs/CONNECTORS.md) or the [unsent Spotify permission inquiry](docs/spotify/SPICETIFY-REQUEST.md). This build never connects to a modified Spotify client.

Thanks to [Spicetify and WebNowPlaying](https://github.com/spicetify/cli), [Data Porter](https://github.com/Prog-Jacob/spicetify-apps/tree/main/apps/data-porter), [Exportify](https://github.com/watsonbox/exportify) and [Find Duplicates](https://github.com/Konsl/spicetify-extensions) for public examples and format references. [Full credits](CREDITS.md) list each contribution and bundled licenses.

## Start in five minutes with sample data

1. Read the [privacy notice](PRIVACY.md) and [user terms](TERMS.md). Choose the [Apple silicon app](#mac-menu-bar-app) or [portable build](#portable-zip-or-source-checkout). The separate Spotify review ZIP contains documentation and evidence only.
2. Launch one worker and pair a browser on the same computer. Keep the one-time code private. The demo runs without Spotify or Apple credentials.
3. Choose **Preview sync**. Look for the destination under each row. Review a few examples, then choose **Review demo sync → Run demo sync**. Only the sample libraries change.
4. Open **Schedule** to try preview-only comparisons, **History** to inspect a run, and **Library** to compare, export or try the recap. When ready for real music, open **Connect accounts** on the host.

## Choose your Spotify plan

On the host, open **Connect accounts** and answer **Do you have Spotify Premium?** The app remembers your choice. Existing sign-ins continue to work.

| Spotify access | How to get started | What happens |
| --- | --- | --- |
| Spicetify, either plan | Choose **Spicetify → Preview sample merge**. | [Local simulation](docs/CONNECTORS.md) with sample favorites only. Live access is unavailable pending written permission. |
| Standard, either plan | Available only in a future approved release. The user will sign in through Spotify without supplying their own client ID. | Intended to support live sync and scheduled additions, subject to Spotify’s approval. |
| Premium | Choose **Yes, Premium → Advanced sign-in** and connect your Personal app. | Live two-way sync, optional scheduled additions and offline playlists for both services. |
| Free with an invitation | Choose **No, Spotify Free → Advanced sign-in**. Enter the public client ID of a trusted app that has added you, then authorize your own account. | Live sync and schedules work as above. Only Apple Music prepares offline music. |
| Free without an invitation, or anyone choosing files | Choose **No, Spotify Free → Import my data**. Choose [Spotify Account data](https://www.spotify.com/account/privacy/), Data Porter JSON or Exportify CSV. [Check file roles](docs/CONNECTORS.md#use-an-existing-local-backup). | Review additions to Apple Music. Use the Spotify checklist or Spotify’s mobile import to finish the reverse direction. Scheduled comparisons are preview only. |

[Spotify’s Personal app rules](https://developer.spotify.com/personal/documentation/web-api/tutorials/building-with-ai) require Premium for the owner of the developer app. The file route needs no Spotify developer app or Spotify subscription payment. Read the [Free setup guide](docs/LOCAL.md#spotify-free-without-an-invitation) for refresh, privacy and coverage limits.

### Live sign-in and renewal

Read the permission summary and select the optional artist or image features you need. Agree to the user terms and authorize transfer of your metadata. Sign in on Spotify’s own page. The local worker exchanges the authorization code and checks access before saving a session. Connecting does not run a sync. A preview can send titles or recording IDs to the destination catalog. You decide whether to submit additions.

For a connection made with v1.2.0 or later, **Accounts → Renew Spotify access** checks the original account before replacing credentials and preserves your settings. The app warns when authorization approaches six months. Provider revocation can happen earlier. **Disconnect** clears live history, profiles, schedules, snapshots and match data. Save any exports you need before disconnecting. [Read the upgrade and recovery steps](docs/LOCAL.md#upgrading-to-120).

## Merge every like and favorite

Choose **Merge favorites & prepare downloads** on Sync. This previews a two-way union of Spotify Liked Songs and Apple Favorite Songs, plus private offline playlists on eligible services. With Spotify Free, choose **Merge favorites & prepare Apple downloads**. An imported copy gives you a checklist for the Spotify side. It leaves ordinary library songs and other playlists out of this shortcut. Review any uncertain recordings, then confirm the additions. Run it again after the apps finish updating to check for gaps.

On a connected Mac, open **Library → Offline listening → Download in Music on this Mac**. Approve the device prompt if requested and check progress in Music. In Apple Music on iPhone or in Spotify Premium, open **Twinspin · Offline favorites** and choose Download in the native app. Each device has its own offline storage. See [Apple’s offline guide](https://support.apple.com/guide/iphone/add-music-and-listen-offline-iph0cff2d191/ios) and [Spotify’s offline guide](https://support.spotify.com/article/listen-offline/).

## Mac menu bar app

Download the matching DMG from [Releases](https://github.com/raghav2005/twinspin-local/releases/latest). Drag Twinspin to Applications and open it, then choose Pair browser from the menu bar. The app includes Node and protects its separate local vault with Keychain. The build is ad-hoc signed and has no Apple notarization. macOS may block it. The portable ZIP or a build from source is also available.

## Portable ZIP or source checkout

1. Install [Node.js](https://nodejs.org/en/download) 22.12 or newer with npm. Download **twinspin-local-v1.4.0.zip** and its SHA-256 file from [Releases](https://github.com/raghav2005/twinspin-local/releases). The release ZIP includes the compiled app and has no additional npm runtime dependencies.
2. Unzip the release. Open a terminal inside the extracted folder and run `npm start`.
3. Visit [http://127.0.0.1:4783/](http://127.0.0.1:4783/) on the same computer. Enter the one-time pairing code from the terminal. Try **Preview sync** with the included demo libraries. Use `npm run pair` for another code.

For the source checkout, run these commands instead of downloading the release.

```sh
git clone https://github.com/raghav2005/twinspin-local.git
cd twinspin-local
npm ci
npm run build
npm start
```

The GitHub-generated source ZIP also needs the install and build steps. For real music, follow [account setup](docs/LOCAL.md#connect-your-own-accounts). Live Apple Music access requires Apple Music with Sync Library and access to a MusicKit signing key. Choose a Spotify route above. You can try the demo, preview an export and build your year in music without connecting either service.

## Schedule a background sync

With an imported Spotify copy, schedules compare the most recent files against Apple Music. Only a new import updates Spotify’s side. Live connections also support automatic additions. Choose **Schedule**, then choose the libraries, frequency, direction and categories. Select a policy and click **Enable schedule**. Name each independent schedule, or edit Main. See the [guide](docs/GUIDE.md) for clock times, Shortcuts and a local Docker installation. Switching the Sync screen between demo and real libraries leaves the saved schedule unchanged.

| Policy | Behavior |
| --- | --- |
| Preview only, the default | Compare both libraries and save pending items to the local inbox. Choose **Review current changes** for a fresh, selectable preview. |
| Auto-add exact matches | After explicit opt-in for real libraries, add unique matching recording or release identifiers. Leave ambiguous versions, partial albums and metadata-only matches for manual review. |

Watching is optional and can significantly increase API usage with large playlists. It preserves the regular schedule. Read [when watches run, what is stored and how to recover](docs/WATCH.md). Saved Spotify exports and the Spicetify preview cannot monitor a real library.

Run hourly, every 3, 6 or 12 hours, daily or weekly. **Run now** uses the saved settings and restarts the interval. **Pause** stops future runs. Closing the browser leaves the worker running. Closing its terminal stops a foreground worker.

For a persistent service on macOS or Linux with systemd, stop the foreground process with Control-C, then run the following commands from the release or built project folder.

```sh
npm run service:install
npm run pair
```

The worker starts at login. It needs an awake, connected computer for real transfers. Missed runs coalesce into one catch-up when the worker next runs. See [service management and upgrades](docs/LOCAL.md#background-service) and [iPhone pairing](docs/LOCAL.md#iphone-on-a-private-network).

## Sync controls

See the [version guide](docs/GUIDE.md) for profiles, playlist rules and safety settings. The default is a two-way union. Preview the first merge and check unmatched tracks. Automatic live additions hold new or public playlists for review unless explicitly allowed, with a default limit of 50 additions per run.

## What moves

| Selection | Mapping |
| --- | --- |
| Liked Songs & Favorites | Spotify Liked Songs and Apple Favorite Songs. Incomplete Apple favorite data triggers a warning. |
| Playlists | Personal playlists with unique normalized names. Create missing lists privately and append missing recordings in source order. Existing lists retain their visibility. |
| Albums | Saved Spotify albums and Apple library albums. Partial Apple albums require a decision before saving a whole release. |
| Artists and favorite albums | Opt in to artist follow and favorite matching. Apple favorite albums can become Spotify saves. |
| Offline favorites | Enable under Profiles & sync rules to build private playlists for the native apps’ Download buttons. |
| Library songs | Ordinary Apple songs use a dedicated Spotify playlist called **Twinspin · Library Songs**, separate from likes. Songs you add to that playlist can flow back to Apple. |

Two-way sync is the default. Either service can also be the sole source. Sync, schedules and Shortcuts only add items. A separate host-only tool in Library can remove specifically reviewed Spotify saves. It is off by default. See [safeguards and supported actions](docs/GUIDE.md). A two-way run can therefore restore something removed from one side. Review the first sync carefully, especially if two unrelated playlists share a name. Apple and Spotify can apply changes asynchronously.

Twinspin transfers catalog metadata. Local audio files, podcasts, play counts, music videos and listening history stay outside the sync. Only use it for your own data and playlists. Check the [Spotify developer policy](https://developer.spotify.com/policy) and [Apple MusicKit guidance](https://developer.apple.com/musickit/).

## Library and year in music

Open Library to compare collections, inspect duplicates, back up and preview a restore. Combine your own unzipped Spotify streaming history and Apple Music play activity files under Your year in music. Recap files stay in browser memory. See [formats and calculations](docs/GUIDE.md).

## Privacy and tests

Only loopback is enabled by default. Internet access is needed for provider sign-in, searches and live syncs. Imported Spotify music metadata, provider tokens, profiles, schedules, browser session hashes, match history, up to eight snapshots and the last 50 detailed runs are stored locally. The portable edition uses AES-256-GCM with an adjacent key under the same OS account. Anyone able to read both files can recover the contents. Protect that account and its backups. The [local guide](docs/LOCAL.md#data-and-privacy) covers revocation and removal.

Run `npm run verify` from source for tests, type checking, production builds and a disposable end-to-end demo. Run `npm run package` after building to create and test the release ZIP. GitHub Actions checks changes on Linux and macOS. A matching version tag publishes a ZIP, Apple silicon DMG and checksums to GitHub Releases. See [test coverage and remaining device checks](docs/TESTING.md). The workflow never receives music credentials or runs anyone’s sync. See [release instructions](docs/ARCHITECTURE.md#release-process).

## For Spotify reviewers and maintainers

The [Business application pack](docs/spotify/README.md) includes [draft answers](docs/spotify/APPLICATION.md), [permissions and endpoints](docs/spotify/PERMISSIONS.md), [applicant worksheet](docs/spotify/APPLICANT.md), [policy questions](docs/spotify/POLICY-REVIEW.md), [demo and test instructions](docs/spotify/REVIEW.md) and [activation steps](docs/spotify/ACTIVATION.md). The separate review ZIP is published alongside the binaries. Keep completed copies and business verification records outside Git.

Run `npm run spotify:check` to inspect the release configuration. The command does not contact Spotify. Run `npm run spotify:pack` to build and verify the evidence archive. See [testing](docs/TESTING.md) for generating a fresh video and the [security guide](SECURITY.md) for reporting concerns.

The MIT license covers the project's code. Provider names and marks belong to their respective owners. Bundled dependency licenses are included in the release.
