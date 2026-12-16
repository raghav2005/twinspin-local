# Architecture and maintenance

Twinspin Local is a personal desktop service with a React UI. Each installation gets one pair of music accounts, one active schedule and one worker. The user chooses the direction and the scope of additions.

## Components

| Component | Responsibility |
| --- | --- |
| `server/cli.ts`, `server/service.ts` | Start the local worker, exclude duplicate processes and configure optional macOS or Linux startup. |
| `server/web.ts` | Serve the compiled UI. Check Host, Origin, JSON request type and browser pairing. Only the loopback endpoint accepts provider account changes. |
| `server/vault.ts` | Encrypt state, replace files atomically, expire codes and hash session tokens. |
| `server/providers.ts` | Exchange Spotify PKCE codes, refresh access, retain rotated refresh tokens and supply Apple authorization headers. |
| `src/spotify.ts`, `src/apple.ts`, `src/http.ts` | Read paginated libraries, search the catalog, verify playlists and write bounded batches. Only the corresponding provider API origin receives each set of headers. |
| `server/engine.ts`, `src/sync.ts` | Own scheduling, manual preview IDs, conservative matching, deduplication, selection and application. |
| `src/main.tsx`, `src/Schedule.tsx`, `src/Review.tsx` | Render manual and background controls, review and recent outcomes. |

## Design choices

- **Local worker.** A foreground-only web app stops when the tab closes. Hosting a shared worker would require central custody of everyone's credentials. Node runs comparisons on the user's computer and serves static assets from the same origin.
- **User-controlled service.** The scheduler checks elapsed time every 15 seconds. The next due time is persisted before each run. A late wake produces one run and a new interval. Daily means every 24 hours, so wall-clock time can shift with daylight saving. A process lock and an operation lock prevent concurrent work within an installation.
- **Conservative unattended writes.** Scheduled review only stores counts. Scheduled additions require a unique compatible ISRC or UPC and exclude partial albums and empty playlists. Metadata matches still require a manual run. Automatic sync may create private lists and append to paired lists, including public ones. The user must explicitly authorize that policy in the live UI.
- **Preview integrity.** The browser sends an opaque ID and selection indexes. The worker keeps the plan and target fingerprints in memory. A new manual preview replaces the old one. A write invalidates any outstanding preview. Host account changes invalidate the current preview and pause live scheduling. Each existing playlist is checked again just before appending. Providers do not offer a shared transaction, so independent changes between that check and the write remain possible.
- **Crash recovery.** Persist a write marker before the first request and update it after each successful batch. An interrupted write pauses the schedule on startup. An accepted request may still have reached a provider before the last local checkpoint. Inspect the destination before resuming.
- **Privacy boundary.** The app assumes a trusted desktop OS account. Browser pairing protects the local UI from unauthenticated visitors. The app uses authenticated encryption with an adjacent owner-only key so unattended startup is possible. A process under the same user can read both files. Keep credentials, pairing data, device state and TLS keys outside Git and CI.

## Development

Use Node.js 22.12 or newer with npm. Run `npm ci`, then `npm run verify`. The source tree uses the TypeScript compiler in check mode. Vite produces the UI and a bundled Node entry point. Run `npm run dev` to rebuild and launch the service locally. Rebuild after source changes.

For isolated tests, use a dedicated temporary parent directory with `TWINSPIN_HOME` and an unused loopback port with `TWINSPIN_PORT`. The automated smoke test creates its own temporary data directory and exercises two consecutive worker processes. Provider tests use fixtures, simulated responses and ephemeral signing keys. Live accounts require separate manual testing. Never add real credentials to a test fixture or GitHub Actions secret.

## Release process

1. Update the version in `package.json` and `package-lock.json`, the download examples and `CHANGELOG.md`. Use a stable semantic version. Review the dependency lockfile.
2. Run `npm ci`, `npm run verify` and `npm run package` on macOS or Linux with zip and unzip. The package script extracts the ZIP into a clean directory and exercises the bundled app without the source checkout's dependencies.
3. Push changes and wait for **Test and release** to pass on main. It runs against Node 22 and 24 on Ubuntu and Node 24 on macOS. Pull requests have read-only repository access.
4. Tag the verified main commit using `git tag -a v0.2.0 -m "Twinspin Local v0.2.0"` with the new version substituted, then push that tag. The tag job repeats verification, checks the package version and attaches the built ZIP and SHA-256 file to GitHub Releases.
5. Verify the release assets and checksum. There is no app deployment, auto-update channel or npm registry publication. Users upgrade their local installation at their discretion.
