# Draft answers for Spotify review

Adapt these drafts to the live form. Include the applicant’s genuine organization, operator and support details before use. Never claim an existing Spotify partnership, a completed live test or an approval that has not been granted.

## Short description

Twinspin Local helps adults move their own saved music and personal playlist metadata between Spotify and Apple Music. It runs on their computer, matches catalog entries, previews changes and supports scheduled additions with explicit permission. It never plays or redistributes Spotify audio.

## Why broader access is needed

The public MIT-licensed application is installed by individual listeners on their own computers. Requiring each listener to register a separate developer application or join a personal allowlist limits access. We seek approval for a product client that eligible Spotify Free and Premium listeners can authorize themselves. We need library and playlist functions only. We do not seek Premium playback, streaming or offline audio privileges for Free users.

## Intended user experience

A listener installs the software, pairs a browser with the local worker and chooses their Spotify plan. In an approved build they select Standard, review the operator, permissions, privacy notice and user terms, authorize the transfer, then sign in on Spotify. Optional artist and image permissions are separate. Apple Music uses a separate MusicKit authorization. A paired phone can operate the host privately. The listener can also try sample data or examine their own downloaded files.

The default comparison combines existing Spotify likes and Apple favorites without deleting items. Ordinary Apple library songs go to a dedicated playlist. The user can limit categories and direction, review proposed matches and approve a subset. New Spotify playlists are private. An owner can explicitly append to an existing public list. The app checks playlist identity and contents before appending. It does not edit lists owned by someone else. User choices, destination names and warnings appear before confirmation.

Schedules start disabled. A review schedule saves pending differences. A separately authorized automatic schedule adds only eligible matches with compatible identifiers. Unknown versions, partial albums, new or public playlists without permission and plans above the configured limit are held. Jobs never remove items. A separate, disabled-by-default desktop tool can remove individually selected Spotify saves after a fresh comparison and typed confirmation. This capability should be disclosed even if the reviewer uses only demo mode.

## What moves and why

The worker compares user-directed selections using titles, artist credits, recording or release identifiers, duration, version information and playlist membership. Catalog searches may send identifiers or names across services before the user chooses to write. An approved action submits the destination service’s IDs. Descriptions and permitted cover images are optional. We seek review of this use as a listener-directed personal data and owned-playlist metadata transfer. No recording, preview audio, playback control, lyrics or stream is combined with the other service.

The Library screen provides operational comparison, export and recovery tools. An independent recap feature takes two listening-history files selected by the user. It runs only in browser memory and does not query Spotify playback history, API data or access tokens. We request a specific determination on this separate feature and can change or isolate it if required. The optional Apple Music download command sends a request to Apple’s native Music app on the user’s Mac. No Spotify media is downloaded by Twinspin.

## Authentication, credentials and architecture

The installation is a public OAuth client using Authorization Code with PKCE and S256. A host-only, paired request initiates sign-in. A random single-use state, verifier and user choices stay in local worker memory. The callback returns to the same loopback origin. The worker exchanges the code directly with Spotify and checks the profile endpoint before persisting a session. There is no hosted callback, credential broker, centralized library store or public sync server. The local worker must be running to perform scheduled operations. A client ID is visible in OAuth requests. We request explicit approval for this public-client distribution model.

## Retention, deletion and support

The Standard design stores authorization, consent date and version, a hash of the Spotify profile ID, job preferences and summary counts locally in an encrypted vault. Live API snapshots, item names in run details and match caches are excluded from disk for Standard. Temporary local review and matching data expire as described in the privacy notice. User-directed CSV or JSON downloads are outside the vault. Advanced Personal mode and user-imported files have separate persistent local storage. The user can disconnect and erase linked data on the host. We cannot reach into an installation to delete a copy remotely. See the [data handling table](PERMISSIONS.md) and [privacy notice](../../PRIVACY.md).

There is no built-in analytics, advertising, sale of music data, user profiling or AI inference with Spotify API content. The repository and public builds are distributed through GitHub. GitHub Actions builds and tests synthetic data. Users may contact the operator through its published channels. Add the applicant’s verified private contact and incident response process here before submission.

## Usage and anticipated volume

This build contains no central activity measurement. Report actual install or pilot data only where available. If active users are unknown, say so. Describe estimates as forecasts, include the way they were derived and separate active users from release downloads.

Estimate requests per day from installations expected to be active, enabled jobs per installation, runs per day and calls for each selected collection. A first scan includes profile and library pages, owned playlist pages and catalog lookups for missing items. Large libraries and small playlist counts behave differently. Subsequent calls depend on category filters, cached lookups, change volume, write batches and verification reads. The default manual workflow makes no scheduled calls. The default interval when enabled is daily. Hourly scheduling is available. A separately enabled watch can read selected collections around every 15 minutes while active, up to about 96 checks a day per job plus fresh comparisons after changes, restarts and bounded retries. Include pagination, follow-up reads and local signals in any usage estimate. No live Spicetify component is present. Local workers cannot coordinate one fleet-wide quota. Explain this limitation and agree on a capacity and backoff plan before broad distribution.

## Funding and commercial use

The current repository is MIT-licensed and this build has no payments, advertising or paid provider bypass. State the operator’s actual business model, any associated services, funding and plans in the application. Do not imply that a permissive software license grants rights in Spotify data or trademarks.
