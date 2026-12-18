# Twinspin Local privacy notice

Effective 18 December 2026 · Notice version 2026-12-18

Twinspin Local is a downloadable, self-hosted tool for transferring your own music library metadata. This notice explains what happens on your devices and what leaves them. The public v1.2.0 build has no shared Spotify sign-in. You can use a developer app you are entitled to use or import your own files.

## Who runs it and how to reach us

You run the worker on your computer. The open-source project at https://github.com/raghav2005/twinspin-local does not host your library, run your schedule or receive your account tokens. For a project privacy question, open a general inquiry at https://github.com/raghav2005/twinspin-local/issues and ask for a private channel if needed. Issues are public. Never attach personal data, pairing codes, exports or keys. In a build with Standard sign-in, the organization and its contact are shown in Accounts before sign-in. For an independently distributed build, also consult that distributor’s notice.

## What the local worker uses

You supply your Spotify plan, connection choice, optional permissions and sync rules. For live access, we use the provider’s authorization process. The worker receives access and refresh tokens for Spotify and a developer token and user token for Apple Music. Spotify provides a profile ID to check access and playlist ownership. For new authorizations the worker saves a one-way hash of the ID to prevent a different account from replacing yours during renewal. It records consent version, sign-in date, requested features and connection method. Twinspin does not ask for your provider passwords, email address or payment information.

The worker reads the categories you request and related metadata needed for comparison, such as liked or favorite tracks, library songs, albums, artists, playlist names, contents, ownership and visibility. It can use catalog IDs, recording codes, dates, duration, display names and artwork links to match, deduplicate, preview and verify additions. Comparing all categories reads more than a single-category preview. Optional artist permissions and image upload permission are separate choices for new sign-ins.

## Data leaving your device

The worker contacts Spotify and Apple directly for sign-in, library reads, matching and changes. Matching can send a recording identifier, artist or title from one service to the other during a preview, even if you approve no writes. A confirmed transfer or enabled automatic job submits the destination IDs and requested playlist information. Existing public playlists can be visible to others. Optional cover copying fetches authorized images from Apple and uploads them to Spotify. Playback and offline audio stay in the native apps.

Apple’s MusicKit script loads when you prepare Apple Music. The browser can request artwork from provider CDNs. The optional update check contacts GitHub. Opening external links takes you to the indicated service. These providers can receive network information such as your IP address. Spotify’s separate mobile importer uses TuneMyMusic under its own consent flow. Twinspin does not supply it with your export or tokens.

The local browser uses loopback by default. If you enable private HTTPS, paired devices can read metadata, approve additions and manage jobs over your network. The host alone manages provider sign-in, removal review and Apple download requests. The worker never sends library data to a Twinspin cloud service, advertising network or AI service. There is no built-in telemetry or sale of data.

## Local files and storage

The Spicetify preview uses disposable sample libraries. It does not inspect Spotify or create a connection. Spotify Account Data, Data Porter JSON and Exportify CSV files are first parsed in the browser. Saving an import sends the selected music collections to the host worker over loopback. It keeps supported music fields in the encrypted vault. Recap files are different. They are processed from user-selected listening exports in page memory and are never requested through Spotify library permissions. Clear files or reload to discard them. A CSV, JSON, checklist or recap you choose to download is an ordinary file under your control.

When you enable library watching, the worker reads the selected collections periodically. Its comparison digest stays in worker memory. Each schedule can keep a last-check time and a pending comparison in the encrypted vault. Pending comparisons store only the reason, retry count and timing. Pausing or replacing the job clears its queued work.

The portable worker uses AES-256-GCM and a key stored alongside the vault under your OS account. Anyone with both files can decrypt it. The Apple silicon menu app uses a separate vault and a login Keychain key. Protect the OS account, disk and backups. The worker can show local notifications when enabled.

## Retention and deletion

The worker keeps authorization until disconnect or replacement. Pairing codes last ten minutes and work once. Paired browser sessions last up to 30 days. A sign-in challenge expires after ten minutes. Approval previews expire after 30 minutes and removal tickets after five. The worker retains up to 50 runs and eight snapshots for review and recovery. In Advanced and file modes these can persist between launches along with saved matches, retry data and schedules. Clear history in History or disconnect Spotify to remove the live records. Replace an import to refresh its contents.

Standard sign-in has stricter storage. Live snapshots, item-level history, catalog caches, retry lists, match memory and inbox titles stay out of the disk vault. While the worker is running, it clears old live snapshots and item details after about 30 minutes and clears matching state when the last live snapshot expires. Job settings, user-selected playlist IDs, aggregate run counts, credentials and consent records can persist for background operation. User-created exports remain separate.

On the host, open Accounts and choose Disconnect under Spotify, or Remove import for files. Confirm to erase the local Spotify connection or import and live history, profiles, schedules, snapshots, pending items, match data and the Shortcut key. This does not remove music from either provider. To revoke Spotify access independently, visit https://www.spotify.com/account/apps/ and remove the app. Disconnect Apple separately. Sign out all browsers to invalidate paired sessions. Close old tabs, clear browser site data and delete your own exports, device backups or the worker directory for a complete local cleanup. The project cannot remotely erase a self-hosted copy.

## Cookies and browser controls

Twinspin sets no tracking cookies and permits no advertising trackers. It uses browser local storage for pairing, appearance, Spotify plan and the last Advanced client ID. A provider may set its own cookies during authorization or through MusicKit under its own policy. We do not authorize third parties to track your browsing for Twinspin. Manage cookies, cross-site tracking and site storage in your browser’s privacy settings. Blocking provider cookies may interrupt sign-in. Clearing local storage requires pairing again and does not stop a running worker.

## Your choices

Decline live access and use the demo or import your data. Choose one-way or two-way comparisons, review the preview, pause jobs and disconnect at any time. For a copy of supported library metadata use Library and export the current snapshot. Correct the original record in its music service and refresh the comparison. Ask the service directly about personal information it holds. Spotify and Apple publish their own policies at https://www.spotify.com/legal/privacy-policy/ and https://www.apple.com/legal/privacy/.
