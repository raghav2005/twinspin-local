# Questions to resolve before public activation

The technical switch is not permission from Spotify. These are open review questions for the applicant and Spotify. The existence of a similar product does not establish approval for Twinspin. Consult current [Developer Terms](https://developer.spotify.com/terms), [Developer Policy](https://developer.spotify.com/policy) and [design requirements](https://developer.spotify.com/documentation/design) before applying.

## Suggested questions for the review team

1. **User-directed transfer.** We propose matching a listener’s saved tracks, albums, artist choices and owned playlists to their own account on another service. Does the personal-data and playlist metadata transfer exception cover user-configured recurring jobs in both directions, as well as manual previews? Which categories and playlist types may be included? Please clarify how the restrictions on integrating content from another service apply to a metadata-only matching screen.
2. **Files, exports and analysis.** The user may request a CSV or JSON of their selections, compare duplicates and inspect unmatched entries. A separate browser-only recap uses user-supplied listening export files, with no Spotify playback-history API access. Does this require separation into a different application or removal for the approved distribution? We will follow the decision and will not present the feature as official Wrapped or Replay.
3. **Storage.** Standard excludes live snapshots, catalog match payloads and item details from disk. In-memory data supports a bounded review and recovery window. Explicitly chosen playlist IDs and job settings persist. Are this retention model, user-directed downloads and per-device removal procedure acceptable? How should third-party deletion notices and revoked access be handled for local installations with no central account directory?
4. **Public client distribution.** Can the verified product use a release-configured identifier with S256 PKCE, a numeric loopback callback, an open-source repository and signed or portable packages? Please confirm permissible handling of the public identifier, forks and local builds. Advanced mode supports an independently authorized Personal registration. Please confirm whether it must be separated from the approved build. We will not rotate identifiers to avoid a quota or user limit.
5. **Permissions and device features.** Please confirm the public playlist scope, opt-in artist permissions, user-authorized cover uploads, private-network control and separate, reviewed library removal tool. Apple Music’s optional native download request never handles Spotify audio. Which capabilities, branding or attributions need changes before distribution?
6. **Rate limits and support.** Each user controls a separate local worker. Is the optional 15-minute watch interval appropriate for a user-selected scope alongside local changes and regular jobs? Please advise on shared app quotas, expected backoff and scale limits. A worker cannot coordinate requests with another installation. We can restrict frequency or concurrency if required.

## Operator review checklist

| Area | Existing safeguard | Evidence or action still needed |
| --- | --- | --- |
| Eligibility and identity | Public product and documented source | Applicant verification, authority, operator name, private contact, jurisdiction and actual distribution facts |
| Notice and agreement | Local notice, terms and two consent choices before new live sign-ins | Review language for the operator, local laws, age eligibility, accessibility and applicable data-transfer obligations |
| Data minimization | Five core permissions and opt-in artists and covers | Verify every scope with production-tier API responses and remove any denied capability |
| Deletion | Host disconnect purges linked local data immediately | Explain externally revoked access, offline devices, prior exports and operator response to deletion requests |
| Version and distribution | Approval-gated build, no client secret, pinned CI, checksums | Confirm authorized distribution and identity treatment. Review public fork behavior and emergency suspension |
| Artwork and branding | Catalog links, service labels and optional rights confirmation | Verify current provider branding, link-back, image treatment and attribution on every screen before activation |
| User-directed transfer | Preview, explicit schedule opt-in and no automatic removals | Obtain a determination on recurring transfer, library exports and separate file-derived recap |
| Additional disclosures | No AI feature using music data in the app | Development used OpenAI Codex for engineering, documentation and synthetic tests. If asked, disclose assistance and verify the applicant’s actual development-tool settings and obligations. Do not submit private data or provider content to AI tools. |

## Hold points

Do not present unverified contact details or a demo recording as evidence of business verification. Do not assert an approved use case while review is pending. If Spotify limits a feature, restrict it in the worker and interface, update the request and public material, add a regression test and submit the revised evidence before a release. If a condition cannot be met while staying local, leave Standard off and document the limitation.
