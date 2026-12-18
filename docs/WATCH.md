# Watch for changes on this computer

[Installation](LOCAL.md) · [Background service](LOCAL.md#background-service) · [Desktop simulator](CONNECTORS.md) · [Tests](TESTING.md)

## Start with the demo

1. Open **Schedule**. Choose **Demo libraries**, **Two-way sync**, **Liked Songs & Favorites** and **Preview only**. For a focused test, clear the other categories.
2. Check **Watch for library changes** and click **Enable schedule**. When testing alongside an existing job, use a new schedule name first.
3. On the host, click **Add a demo like**. This adds a song to the sample Spotify collection and invalidates older demo previews. **Comparison queued** shows the earliest time the worker can run. Add another like within 30 seconds to see both changes collected into one comparison.
4. Wait about 30–45 seconds with the worker awake, or choose **Run now** to use the saved policy immediately. Open the **Approval inbox** and review the new comparison. A preview does not alter either destination. Inspect the run in **History**.
5. Use **Pause** to stop a job and drop its pending check. Restarting the worker resets the sample libraries. It keeps your saved jobs, queued checks and history. Disable any test jobs you no longer want.

## Use your authorized libraries

Connect Apple Music and a supported live Spotify account on the host. Preview a small manual merge first. On **Schedule**, select **My libraries** and save a separate watch. Start with favorites only. Spotify Liked Songs correspond to Apple Favorite Songs. Ordinary Apple library tracks use their own playlist. Turn on additional categories when you are satisfied with the volume and matching.

**Preview only** is the default. Choosing **Auto-add exact matches** for live music requires confirmation. A detected change or restart can then add music between regular scheduled runs. Existing public playlist, new playlist, filtering, conflict and maximum-addition rules still apply. Watching never schedules removals. If you manually unlike a song on just one service, the default merge can add it again. Choose a different conflict rule if you want previous removals held for review.

Use one focused job before adding overlapping watches. Each watch may read many pages from each provider. Disable watching and use a daily schedule for very large playlists or constrained quotas. A Free user with authorized access can watch libraries. Imported copies are static, so their jobs remain preview-only with watching disabled. The Spicetify setup simulation is separate from these jobs and never connects to Spotify Desktop.

## When does a comparison run?

| Event | Worker behavior |
| --- | --- |
| Enable a new watch | The next idle tick reads the selected scope to establish a baseline. Use Run now to compare existing differences immediately. |
| An addition in Twinspin or a sample like | Other matching watches on the same demo or live libraries receive a local signal. A watch groups changes for 30 seconds from the first signal. |
| An edit in a provider app | The worker checks selected libraries approximately every 15 minutes while awake and idle. A changed fingerprint queues a fresh comparison. There is no provider push notification. |
| Regular schedule comes due | The ordinary cadence still applies. A queued check takes precedence so a due job does not run again immediately. A change before the normal deadline leaves it intact. |
| Worker restart | A saved watch recovers pending work or queues one catch-up comparison. An interrupted write takes priority and pauses scheduling. |
| Quiet hours, sleep or other work | Wait for the next eligible idle tick. Quiet hours use the host clock and apply to watch checks and queued comparisons. A user-triggered Run now is immediate. |
| Replace or pause a job, or change accounts | Discard its pending check. Account changes pause affected live schedules. Review access and save your job again. Same-account Spotify renewal keeps settings. |

The worker checks its timers every 15 seconds and performs one operation at a time. The 15-minute library check uses provider reads for the selected scope. A changed collection requires a second fresh scan with the saved rules. Changes between two checks that cancel each other may go unnoticed. A browser or iPhone can be closed while the worker is running. An iPhone alone cannot perform these checks.

## How recovery works

Each watched job has at most one pending comparison. The encrypted vault retains the reason, first signal time, next eligible time and retry number. Queued records have no track IDs, access tokens or write requests. The in-memory fingerprint ignores ordering of liked songs but detects changes to playlist order, repeated tracks, playlist identity and relevant version metadata.

- A transient connection or server failure before a write leads to another comparison after 1, 5, 15 and 60 minutes. Each attempt reads the current libraries. Pending backoff survives a restart. Automatic attempts stop after four failed retries. The job then pauses.
- A permission, subscription, authorization or persistent quota error needs attention. Check History, the provider account and any provider waiting period. Reauthorize if necessary and save the job again.
- A failed or interrupted write pauses scheduling. With verification enabled, an unconfirmed addition pauses watches on the affected demo or live pair. Wait for the apps to refresh, review both sides, then run a fresh preview before resuming. An item may already have been accepted.
- **Run now** overrides the wait and uses the saved write policy. Choose **Pause** and inspect a manual preview if uncertain. Dismissing an inbox item only hides that review.

## How recordings are chosen

The engine prefers matching ISRCs for recordings and UPCs for releases. It normalizes identifier case and separators. Two different results with the same identifier require a decision. The automatic selector checks the chosen identifier again, including when a prior choice was remembered. It also checks known explicit flags, track counts, a 2.5-second duration tolerance and edition labels such as live, remix, radio edit, acoustic and remaster.

If only a close title is available, the review list ranks candidates using accents, punctuation, featured-artist suffixes, artist, compatible edition and duration. This ranking cannot authorize an automatic addition. A strong metadata match can be preselected for a manual review. Inspect live recordings, remasters and missing labels. Neither catalog guarantees complete recording metadata.
