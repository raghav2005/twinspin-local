# Twinspin Local

[Download the latest release](https://github.com/raghav2005/twinspin-local/releases/latest) · [Setup & troubleshooting](docs/LOCAL.md) · [Architecture](docs/ARCHITECTURE.md) · [MIT license](LICENSE)

Sync your own Apple Music and Spotify libraries from one computer. Twinspin runs a local web interface and a background worker. Use a browser on the host, or pair an iPhone on your private network. Every installation uses its own provider credentials. No Twinspin cloud account, hosted dashboard or remote scheduler is required.

## Mac menu bar app

Download the matching DMG from [Releases](https://github.com/raghav2005/twinspin-local/releases/latest). Drag Twinspin to Applications and open it, then choose Pair browser from the menu bar. The app includes Node and protects its separate local vault with Keychain. The build is ad-hoc signed and has no Apple notarization. macOS may block it. The portable ZIP or a build from source is also available.

## Start in three steps

1. Install [Node.js](https://nodejs.org/en/download) 22.12 or newer with npm. Download **twinspin-local-v0.9.0.zip** and its SHA-256 file from [Releases](https://github.com/raghav2005/twinspin-local/releases). The release ZIP includes the compiled app and has no additional npm runtime dependencies.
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

The GitHub-generated source ZIP also needs the install and build steps. For real music, follow [account setup](docs/LOCAL.md#connect-your-own-accounts). You need Apple Music with Sync Library, access to a MusicKit signing key, and a personal Spotify developer app whose owner has Premium. The demo works without these.

## Schedule a background sync

Choose **Schedule**, then choose the libraries, frequency, direction and categories. Select a policy and click **Enable schedule**. Name each independent schedule, or edit Main. See the [guide](docs/GUIDE.md) for clock times, Shortcuts and a local Docker installation. Switching the Sync screen between demo and real libraries leaves the saved schedule unchanged.

| Policy | Behavior |
| --- | --- |
| Preview only, the default | Compare both libraries and record counts. Choose **Review current changes** for a fresh, selectable preview. |
| Auto-add exact matches | After explicit opt-in for real libraries, add unique matching recording or release identifiers. Leave ambiguous versions, partial albums and metadata-only matches for manual review. |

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

Only loopback is enabled by default. Internet access is needed for provider sign-in, searches and live syncs. Provider tokens, schedule, browser session hashes and the last 50 run summaries are stored locally. The data file uses AES-256-GCM with a key stored under the same OS account. Anyone able to read both files can recover the contents. Protect that account and its backups. The [local guide](docs/LOCAL.md#data-and-privacy) covers revocation and removal.

Run `npm run verify` from source for tests, type checking, production builds and a disposable end-to-end demo. Run `npm run package` after building to create and test the release ZIP. GitHub Actions checks changes on Linux and macOS. A matching version tag publishes the ZIP and checksum to GitHub Releases. The workflow never receives music credentials or runs anyone’s sync. See [release instructions](docs/ARCHITECTURE.md#release-process).

The MIT license covers the project's code. Provider names and marks belong to their respective owners. Bundled dependency licenses are included in the release.
