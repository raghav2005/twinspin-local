# Architecture and maintenance

Twinspin Local is a personal desktop service with a React UI. Each installation gets one pair of music accounts, independent schedules and one worker. The user chooses the direction and the scope of additions.

## Components

| Component | Responsibility |
| --- | --- |
| `server/cli.ts`, `server/service.ts` | Start the local worker, exclude duplicate processes and configure optional macOS or Linux startup. |
| `server/web.ts` | Serve the compiled UI. Check Host, Origin, JSON request type and browser pairing. Only the loopback endpoint accepts provider account changes. |
| `server/vault.ts` | Encrypt state, replace files atomically, expire codes and hash session tokens. |
| `server/providers.ts` | Exchange Spotify PKCE codes, refresh access, retain rotated refresh tokens and supply Apple authorization headers. |
| `src/spotify.ts`, `src/apple.ts`, `src/http.ts` | Read paginated libraries, search the catalog, verify playlists and write bounded batches. Only the corresponding provider API origin receives each set of headers. |
| `server/connector.ts`, `src/ConnectorPreview.tsx` | Check the version, supported operations and availability of an in-process sample connector. [Contract and boundaries](CONNECTORS.md#connector-contract). |
| `src/SpotifySetup.tsx`, `src/imports.ts`, `src/free.ts` | Ask about Premium, preview Account Data, parse music metadata on the browser and worker, and generate the manual Spotify checklist. |
| `server/watch.ts` | Compute in-memory library fingerprints, restrict the observed scope, queue comparison signals and bound pre-write retries. [Watch behavior](WATCH.md). |
| `server/engine.ts`, `src/sync.ts` | Own scheduling, manual preview IDs, conservative matching, deduplication, selection and application. |
| `src/main.tsx`, `src/Schedule.tsx`, `src/Review.tsx` | Render manual and background controls, review and recent outcomes. |

## Design choices

- **Local worker.** A foreground-only web app stops when the tab closes. Hosting a shared worker would require central custody of everyone's credentials. Node runs comparisons on the user's computer and serves static assets from the same origin.
- **User-controlled service.** The scheduler checks elapsed time every 15 seconds. The next due time is persisted before each run. A late wake produces one run and a new interval. Daily means every 24 hours, so wall-clock time can shift with daylight saving. A process lock and an operation lock prevent concurrent work within an installation.
- **Conservative unattended writes.** Scheduled review stores pending titles and counts. Reviewing a job rebuilds its plan. Scheduled additions require a unique compatible ISRC or UPC and exclude partial albums and empty playlists. Metadata matches still require a manual run. New and public lists require additional live schedule permissions. The user must explicitly authorize that policy in the live UI.
- **Preview integrity.** The browser sends an opaque ID and selection indexes. The worker keeps the plan and target fingerprints in memory. A new manual preview replaces the old one. A write invalidates any outstanding preview. Host account changes invalidate the current preview and pause live scheduling. Each existing playlist is checked again just before appending. Providers do not offer a shared transaction, so independent changes between that check and the write remain possible.
- **Crash recovery.** Persist a write marker before the first request and update it after each successful batch. An interrupted write pauses the schedule on startup. An accepted request may still have reached a provider before the last local checkpoint. Inspect the destination before resuming.
- **Privacy boundary.** The app assumes a trusted desktop OS account. Browser pairing protects the local UI from unauthenticated visitors. The portable edition uses authenticated encryption with an adjacent owner-only key so unattended startup is possible. A process under the same user can read both files. Keep credentials, pairing data, device state and TLS keys outside Git and CI.

## Change handling

Only a saved, enabled watch can queue work. The scheduler uses a single pending record per job. The first signal fixes a 30-second window. Additional signals cannot shorten a retry delay. Quiet hours and the worker lock take priority. A restart preserves the existing deadline, or requests one catch-up when there is no record. Before a watched run the worker persists a pending comparison. Completion clears it with the run record. Write intent is kept separately, so crash recovery can pause all scheduling before a comparison is resumed.

Periodic observations read the requested scope, including favorite and playlist dependencies for offline and smart lists. A SHA-256 digest of relevant fields is held in a weak map keyed by the schedule. Curated list order matters, library order does not. The baseline never leaves the worker. A change causes a fresh scan. No external webhook, analytics service, credential relay or third-party code loader is involved. The authenticated demo-like route selects a fixed in-memory demo provider, checks the saved job and accepts no supplied media or target. Phones cannot call that route.

## Standard sign-in and approval boundary

The release file `server/spotify-release.json` contains a disabled flag and empty public fields. The build checks the file against an exact field list. Standard uses the release client only. The UI cannot set the flag or substitute an ID. A configured ID is a public OAuth identifier and cannot prove that a particular binary is authentic. The operator must obtain distribution approval before including one. See the [activation runbook](spotify/ACTIVATION.md).

The host generates a single pending sign-in, stores a hash of the paired session, verifier, client choice, plan and options in memory, and sends the browser to Spotify. Expiry, a new sign-in, cancellation, disconnect or worker restart invalidates the attempt. The verifier never appears in the authorization URL. Callback validation and token exchange happen inside the worker operation lock. A profile read verifies actual access. A one-way digest of the profile ID binds renewal to the same account. A valid renewal keeps profiles and schedules. It invalidates open approvals, so scan again after renewal.

Five permissions support the core flows. Optional artist and cover permissions are independent. The worker enforces permission constraints for current features even when a saved profile supplies old rules. The browser shows authorization date and feature choices without receiving access tokens. The application pack lists the [scope-to-endpoint mapping](spotify/PERMISSIONS.md).

A Standard session uses a filtered view of the state when the vault is written. Live snapshots, match caches, itemized history, undo IDs and pending item titles stay in memory. The worker expires review details on its periodic tick. Aggregate counts, credentials, preferences and routing configuration remain for scheduled operation. Advanced and file modes retain the local recoverability behavior described below. Spotify disconnect removes live records and jobs while preserving unrelated Apple credentials and demo records.

## Spotify access

A host can provide one OAuth session or one imported library. A self-reported Free plan changes offline preparation but grants no authority. The pending PKCE attempt retains the preference locally throughout the redirect. Token refresh leaves the preference intact. Legacy sessions keep their previous behavior until the user chooses a plan.

The host-only import checks the previous import timestamp and validates the submitted files again before replacing the saved copy. The encrypted vault retains music metadata. Status reports counts, coverage and import time. The file provider has no token or network client. It cannot write, remove or query the Spotify catalog. Import changes use the account change boundary, so earlier approvals are invalidated and live jobs stop. File schedules run in review mode only.

The planner creates manual Spotify tasks for scans, mixes, empty playlists and restores. These have no candidates, cannot be searched through the provider or selected for a batch, and remain pending in run reports. A checklist link opens Spotify only when the user follows it. Optional mobile transfer is operated by Spotify and TuneMyMusic outside Twinspin. File coverage and timestamps can be incomplete. The worker never treats an import as authority for destructive synchronization.

## Additional boundaries

The native app passes a Keychain key to its child using a pipe. Only the host can manage accounts, issue phone codes, request Music downloads or review removals. A hashed Shortcuts token only triggers enabled named schedules. No schedule accepts removal commands. Cleanup decisions require a short-lived, session-bound ticket and an additional fresh comparison. Apple-side removal stays manual. Snapshot imports re-resolve provider IDs through the catalog. CSV export neutralizes formula prefixes.

The archive and retry tracker share the local encrypted vault. Match caching is bounded at scan boundaries. Per-playlist ID links survive renames once observed together. The host rechecks target ownership and contents before writes. A job’s explicit clock time uses local weekdays. Elapsed schedules retain the original interval behavior. The recap parser runs in the browser and receives no provider credentials.

## Development

Use Node.js 22.12 or newer with npm. Run `npm ci`, then `npm run verify`. The source tree uses the TypeScript compiler in check mode. Vite produces the UI and a bundled Node entry point. Run `npm run dev` to rebuild and launch the service locally. Rebuild after source changes.

For isolated tests, use a dedicated temporary parent directory with `TWINSPIN_HOME` and an unused loopback port with `TWINSPIN_PORT`. The automated smoke test creates its own temporary data directory and exercises two consecutive worker processes. Provider tests use fixtures, simulated responses and ephemeral signing keys. Live accounts require separate manual testing. Never add real credentials to a test fixture or GitHub Actions secret.

## Release process

1. Update the version in `package.json` and `package-lock.json`, the download examples and `CHANGELOG.md`. Use a stable semantic version. Review the dependency lockfile.
2. Run `npm ci`, `npm run verify`, `npm run package` and `npm run spotify:pack` on macOS or Linux with zip and unzip. The package script extracts the ZIP into a clean directory and exercises the bundled app without the source checkout's dependencies.
3. Push changes and wait for **Test and release** to pass on main. It runs against Node 22 and 24 on Ubuntu and Node 24 on macOS. Pull requests have read-only repository access. The [test guide](TESTING.md) covers Chrome, WebKit, Docker, native packaging and optional live checks.
4. Tag the verified main commit using `git tag -a v1.2.0 -m "Twinspin Local v1.2.0"` with the new version substituted, then push that tag. The tag job repeats verification, checks the package version and attaches the application ZIP, separate review ZIP, Mac disk image and SHA-256 files to GitHub Releases.
5. Verify the release assets and checksum. There is no app deployment, auto-update channel or npm registry publication. Users upgrade their local installation at their discretion.
