# Authorization, data flow and API inventory

## Trust boundaries

1. The browser pairs to the local worker with a short-lived code. Account routes require same-origin JSON, the expected Host header and a valid bearer session on the host listener. Pairing an iPhone does not delegate provider account management.
2. The host sends plan, method, consent version, transfer authorization and optional permissions to `POST /api/spotify-begin`. For Standard the worker selects one configured release ID and ignores a supplied ID. For Advanced the listener supplies a public ID they are allowed to use.
3. The worker creates a random verifier and state, ties them to the initiating session, and returns an authorization URL. The browser follows it to Spotify. The verifier stays in worker memory. A new attempt supersedes the previous one. The lifetime is ten minutes.
4. Spotify returns to `http://127.0.0.1:4783/` by default. The browser removes query parameters from the address bar and forwards the code and state to `POST /api/spotify`. The worker rejects a missing, expired, replayed or mismatched attempt before token exchange. The same loopback URI is used for authorization and exchange. See [Spotify’s redirect rules](https://developer.spotify.com/business/documentation/web-api/concepts/redirect_uri).
5. The worker posts to `https://accounts.spotify.com/api/token` with a PKCE verifier and public identifier. No client secret is used. A successful exchange must include renewable access. Returned scopes are checked when supplied. The worker performs `GET /v1/me` before storing credentials. This catches a denied app or absent invitation even if the OAuth redirect succeeded.
6. The worker refreshes short-lived access directly. Refresh preserves the connection method, account hash, permission choices and original authorization date. A rotated refresh token replaces the former value. Explicit renewal checks the same Spotify account hash. A different account requires disconnect first. A rejected sign-in leaves the prior session intact.

The browser does not receive Spotify access or refresh tokens through status. An authorization URL contains the public client ID, state and challenge. Keep those out of logs. Current dashboard registrations can require reauthorization after 180 days. A reminder near that time is guidance. Revocation can happen earlier. Check [Spotify’s refresh token documentation](https://developer.spotify.com/business/documentation/web-api/concepts/refresh-tokens).

## Scope justification

All Web API paths below are relative to `https://api.spotify.com`. The first five scopes support the default local library and playlist workflow. The last three require explicit feature choices on new sign-ins. See [Spotify’s scope definitions](https://developer.spotify.com/business/documentation/web-api/concepts/scopes).

| Scope | User-facing reason | Representative operations |
| --- | --- | --- |
| `user-library-read` | Compare saved tracks and albums and verify additions | GET /v1/me/tracks and /v1/me/albums |
| `user-library-modify` | Save approved tracks and albums. The separate host-only removal tool can also remove reviewed saves | PUT or DELETE /v1/me/library for tracks and albums |
| `playlist-read-private` | Find the listener’s own private lists, read contents and check current order before appending | GET /v1/me/playlists and /v1/playlists/{id}/items |
| `playlist-modify-private` | Create private lists and append approved songs | POST /v1/me/playlists and /v1/playlists/{id}/items |
| `playlist-modify-public` | Append to an existing public list owned by the user. Scheduled writes require separate permission | POST /v1/playlists/{id}/items |
| `user-follow-read` | Optional artist comparison | GET /v1/me/following?type=artist |
| `user-follow-modify` | Optional approved artist follows | PUT /v1/me/library with artist URIs |
| `ugc-image-upload` | Optional cover for a newly created playlist, with a separate rights confirmation | PUT /v1/playlists/{id}/images |

The [profile request](https://developer.spotify.com/business/documentation/web-api/reference/get-current-users-profile) needs a user token and no email or private profile scope. The plan question is self-reported. Catalog matching uses GET /v1/search. No playback, streaming, recently played, email, private profile or currently playing scopes are requested. The [library write endpoint](https://developer.spotify.com/business/documentation/web-api/reference/save-library-items) uses different scopes for different URI types.

## What persists

| Information | Location and lifetime | How to clear |
| --- | --- | --- |
| User tokens, consent version and date, identity hash and access choices | Encrypted host vault while connected | Disconnect on host and revoke provider access separately |
| Browser access | Local browser token and up to ten hashed sessions on host, up to 30 days | Sign out here or all browsers |
| PKCE verifier and state | Worker memory, one successful validation or ten-minute validity | Cancel, supersede with a new attempt or restart |
| Standard review snapshots and titles in live run details and inbox | Worker memory only, approximately 30 minutes per snapshot or run | Disconnect, expire or stop the worker |
| Standard match data, conflict journal, unresolved titles | Worker memory during active review, cleared once no live snapshot remains | Disconnect or stop the worker |
| Plan settings, selected playlist IDs, schedule rules, consent and run counts | Encrypted vault for operation across restarts | Clear history or disconnect Spotify |
| Advanced and import data | Encrypted vault, up to eight snapshots and 50 runs, plus imported library and matching state | Remove import or disconnect. Replacing files clears snapshots and mapping state |
| User-requested downloads | User’s chosen folder, outside the vault | User deletes the files and any copies |
| Recap input and calculated listening totals | Separate file inputs in the active browser page | Clear files or reload |

The portable edition stores a key file beside its encrypted state. An attacker with OS access to both can decrypt it. The menu app uses Keychain. Local HTTPS is optional. The browser can load provider artwork and MusicKit as described in the notice. State snapshots and the artwork endpoints are distinct. Optional artwork transfers use a bounded request and destination-specific authentication.

## Failure handling and review

An unavailable Standard configuration fails closed. Existing Advanced credentials are never repurposed as a shared app ID. Unauthorized provider responses stop the operation. An uncertain write is not retried automatically. Verify the destination before retrying a partial transfer. The worker records interrupted operations and pauses schedules when necessary. Read requests have bounded retry behavior. A successful match is not proof a provider accepted a write. Manual approvals reference a worker-held preview, and scheduled writes require strict matching and separate consent.

Implementation entry points include `server/spotify-login.ts`, `src/spotifyAccess.ts`, `server/providers.ts`, `server/web.ts`, `server/vault.ts`, `server/engine.ts` and `src/spotify.ts`. The corresponding automated cases are in `tests/business.test.ts`, `tests/free.test.ts` and `tests/final.test.ts`.
