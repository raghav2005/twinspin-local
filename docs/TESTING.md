# Verification and release checks

All automated runs use synthetic music, simulated provider responses and isolated local directories. No Apple or Spotify account is needed. These tests cannot establish account eligibility, regional availability, device storage, successful streaming authorization or the contents of a real library.

| Check | Coverage |
| --- | --- |
| `npm ci && npm run verify` | TypeScript, production UI and worker, provider contracts, merge convergence, removal guards, scheduling, vault, private phone routes, HTTP restart and desktop worker protocol |
| `npm run package` | Extract the compiled ZIP in a fresh directory and run the HTTP tests against that copy |
| `npm run test:browser` | Installed Chrome at 1280 and 390 pixels, with a temporary worker and a fresh isolated browser context |
| `npx playwright install webkit && WEBKIT=1 npm run test:browser` | The same flows in WebKit. This is a browser simulation, with no physical phone involved. |
| `npm run mac` | After packaging, use Xcode and a standalone Node 24 binary on macOS. Set NODE_BINARY to its absolute path if needed. Compile the menu app, verify its signature, run both smoke tests with the bundled Node, create the DMG and verify it. |
| Docker job | Build and run Compose on Linux, wait for the local listener and exercise the pairing command |

The Free tests use synthetic Account Data, including multi-part playlists, repeats, local tracks, missing fields and unrelated files. They check the read-only provider, review and verification of Apple additions, CSV safety, manual Spotify tasks, plan authorization, schedule guards, account changes and live invitation behavior. HTTP tests exercise encrypted persistence, stale refresh rejection, removal and phone restrictions. The browser suite uses a real temporary import and simulates Apple status and preview responses for the checklist. No OAuth or TuneMyMusic consent takes place.

The browser suite exercises Premium and Free onboarding, pairing, the offline preview, saved profiles, review and confirmation, scheduling, history, backups, combined listening exports, playlist composition, removal controls starting off and appearance changes. The large-library fixture starts with 2,000 favorites per service and 1,000 shared. It requires 3,000 distinct IDs on each side and zero remaining proposals on another scan. The Music download script is compiled on macOS. The tests substitute the download response and never request real audio.

## v1.2.0 sign-in and distribution checks

- `npm run spotify:check` validates the release configuration and prints the callback and permissions. In v1.2.0, `npm run spotify:check -- --ready` must exit nonzero because Standard has no approved client. This is a negative test. The inspector makes no network calls.
- `tests/business.test.ts` injects a fictional operator only into test instances. It checks Free and Premium client selection, optional scopes, S256 verification, session binding, cancellation, expiry, replay rejection, denied authorization and same-account renewal. The vault test reopens the encrypted file and verifies the absence of Standard review data. It advances the clock to test expiry and checks local data cleanup.
- `tests/free.test.ts` exercises an Advanced login against a temporary worker with simulated provider responses. `tests/final.test.ts` checks that a paired phone cannot initiate a sign-in. HTTP smoke tests check the app and ZIP callback, disabled Standard gate, missing consent and cancellation. No provider session is created.
- The browser suite verifies unchecked consent, visible notices, Advanced cancellation through an intercepted navigation, file comparison and an enabled Standard interface simulated entirely in the test browser. It checks both desktop and phone widths in Chrome and WebKit. Run `npm run build` before browser tests. These tests do not exercise consent with real Spotify credentials.
- `npm run spotify:evidence` uses a temporary application directory, Chrome and Playwright’s video encoder. Install the encoder with `npx playwright install ffmpeg` when needed. The script rejects nonlocal browser requests and records a synthetic walkthrough after pairing. Review the generated images, video and any displayed fields manually.
- `npm run spotify:pack` checks that the allowlisted documents and evidence are present, detects absent relative document targets, rejects common secret patterns and verifies the extracted contents byte for byte. In the extracted folder run `shasum -a 256 -c SHA256SUMS`. The outer ZIP checksum is published next to the release. Never include applicant verification material.

## v1.3.0 desktop and imports

Run the suite or use `node --import tsx --test tests/connector.test.ts`. The fixtures include quoted CSV fields, alternate file roles, Data Porter nested collections, unrelated profile sections, duplicate IDs, local tracks, excessive inputs, unsupported interfaces, a cancelled read and an offline connector. The sample starts fresh on every request. The test forbids external network access, verifies four exact additions and requires zero remaining exact additions on rescan.

The packaged worker rejects unpaired calls, a live simulation mode and Spicetify as an OAuth method. A paired phone cannot use the simulation route. Browser tests select the new setup option on both plans and exercise merge, offline, reconnect and both new import previews. This is a test of Twinspin’s connector contract only. It does not establish permission or compatibility with Spotify Desktop.

## v1.4.0 queue and matching checks

Run `node --import tsx --test tests/watch.test.ts` for deterministic time-based cases. Tests check immediate local signals, changed and unchanged provider snapshots, playlist order, quiet hours, overlapping checks, coalescing, separate schedules, account changes, suspended writes, denied access, encrypted restart, fresh reads and four retry delays. They also exercise ambiguous identifiers, version conflicts, diacritics and review-only ranking. The browser suite confirms a file job cannot watch, submits an actual demo like, inspects the queued status and drains the queue with Run now. The packaged worker smoke test includes queue persistence through a real process restart.

After building, run `TWINSPIN_REALTIME_TEST=1 node scripts/smoke.mjs` to wait for a real 15-second scheduler tick after the 30-second change window. This optional check takes roughly 45 seconds. It verifies that a review is generated without an explicit Run now, checks the timestamp against the saved deadline and confirms zero writes. It uses an isolated temporary directory and demo data.

## Optional real-device validation

1. Review both provider dashboards, sign in locally and check that the visible account pair is the intended one. Keep schedules paused.
2. Compare and export a private snapshot. Check a small favorite selection and the precise editions. Approve only intended additions. Wait for both apps to finish processing, then compare again.
3. Test two new personal playlists with different names, link the IDs and rename one. Confirm order, duplicate choices and read-only warnings. Check the optional Apple-to-Spotify cover with artwork you own.
4. Enable a preview-only schedule and check quiet hours, wake behavior and the inbox. Check iPhone pairing over your trusted private HTTPS connection. A physical device is required to verify Shortcuts, MusicKit prompts and offline listening.
5. On the Mac, verify Keychain access, the menu bar, and notification permission. Prepare the offline favorites playlist. Request the Music download, then verify completion in Music. Use the native Spotify Download button on Premium. On Free, verify that offline preparation targets Apple Music only. Try offline playback on each device separately.
6. Review real export headers before comparing a recap against your own records. The two providers may use different reporting windows, thresholds and credits.
7. For Free, verify your own Account Data files and an invited account separately when available. Check playlist coverage, Apple editions, checklist search results, file refresh and the absence of unattended writes in file mode.
8. Keep removals off on real libraries during testing. Exercise removal previews, expiry, authorization and changes during confirmation using the isolated tests.
