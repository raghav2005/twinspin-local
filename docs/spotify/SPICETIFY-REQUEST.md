# Request for written guidance on an optional desktop connector

**Prepared for the Twinspin Local maintainer · Unsent.** This inquiry is separate from Spotify Business verification. No live Spicetify adapter is included. The desktop screen runs on synthetic data.

## Where to ask

Use the [Spotify developer community](https://developer.spotify.com/community) and select **Join the forum**. It is public. Use the short routing question below to ask for the right team or a private channel. If Spotify has already given you a private developer support or review channel, use that directly. I could not verify a dedicated Spicetify permission form. A peer response, an unanswered post or a Business approval alone would not grant this permission.

### Public routing question

> I maintain [Twinspin Local](https://github.com/raghav2005/twinspin-local), an open-source local music-library transfer tool. Before developing or testing a live desktop connector, I would like to ask Spotify whether an optional Spicetify integration could be approved for user-directed metadata transfers. The current preview is entirely simulated. Which team can review this in writing, and is there an approved alternative for an individual open-source maintainer to support Spotify Free users without separate invitations?

## Draft for the reviewing team

**Subject — Permission inquiry for Twinspin Local and an optional Spicetify desktop integration**

Hello Spotify Developer Platform team,

I maintain Twinspin Local, an MIT-licensed project distributed through GitHub. I am approaching you as an individual open-source maintainer. Each listener runs the app and its scheduler on their own computer. There is no hosted Twinspin account, central token store or service that collects listeners’ libraries.

I would like written guidance before developing, testing or distributing any integration with [Spicetify](https://github.com/spicetify/cli), a third-party project that modifies the Spotify desktop client. Twinspin currently has a sample-only setup screen. It uses fictional test accounts, makes no Spotify requests and installs no extension. Our supported live connection uses Spotify Web API authorization. We also support local files.

The intended audience includes Free and Premium listeners. We would like to support users who cannot obtain their own developer access or an invitation. Our proposed optional connector would read a consenting listener’s saved tracks, saved albums, followed artists and playlists they own. It would identify recordings using titles, artists, duration, Spotify identifiers and available ISRCs or UPCs. Twinspin would use the minimum necessary metadata to find matches in Apple Music, and vice versa. The listener could add missing likes, saved albums, artist follows and tracks to their own playlists. Each service keeps existing items. The connector would offer no delete operation.

The proposed default is a manual preview. A separately enabled local schedule could rescan when libraries change and add only unique, compatible identifier matches within user-set limits. Ambiguous editions would wait for review. We would support an authenticated, narrowly scoped local connection, disconnection at any time and deletion of local records. The desktop extension would never receive Twinspin pairing credentials, Apple tokens or other service credentials. It would neither extract nor transmit Spotify session tokens or cookies. We would implement only access methods and data retention you explicitly permit.

There would be no audio capture, ripping, playback control, changes to advertisements, unlocking of Premium features, training of models or resale of user data. No Spotify audio would be transferred or downloaded through this connector. We would keep this integration separate from listening statistics and other optional features pending your guidance.

Could you please confirm the following in writing?

1. Do Spotify’s User Guidelines and developer terms permit any such client extension, even for private testing? If a separate agreement or written exception is required, who can review it?
2. Is there a supported authorization method for this use case on both Free and Premium? We will not treat access to a signed-in desktop client as permission to use private interfaces or work around API access limits.
3. Which reads, matching lookups, cross-service metadata transfers, additions and user-initiated or scheduled triggers are permitted? Are there special limits for playlists, attribution, retention, rate limits or account tiers?
4. Would approval cover public source distribution and local installation by independent users? Would each user or the maintainer need a separate app registration, organization or review?
5. If the desktop extension is not allowed, can you recommend an official alternative, a limited test program or an appropriate review channel available to an individual maintainer?

We will keep the live integration disabled unless Spotify explicitly permits a defined approach. We are happy to narrow the scope, including to a one-time read-only transfer, or use a supported alternative.

[Project and source](https://github.com/raghav2005/twinspin-local) · [Simulation and data flow](https://github.com/raghav2005/twinspin-local/blob/main/docs/CONNECTORS.md) · [Privacy notice](https://github.com/raghav2005/twinspin-local/blob/main/PRIVACY.md) · [Review walkthrough](https://github.com/raghav2005/twinspin-local/blob/main/docs/spotify/REVIEW.md)

Thank you for your guidance,

[Maintainer name]
[Monitored private contact]

## Before sending and after a reply

- Replace the two signature placeholders privately, verify the product description and use the correct reviewer channel. Include only public demo material if requested. Keep private contact data, account details, documents, keys, actual libraries and correspondence outside Git.
- Recheck the [User Guidelines](https://www.spotify.com/uk/legal/user-guidelines/), [Developer Terms](https://developer.spotify.com/terms) and [Developer Policy](https://developer.spotify.com/policy). The exception for users transferring their personal data or own playlist metadata does not establish permission to modify a client.
- Retain a written decision privately, with date, authorized team, covered interfaces, plans, distribution rights and conditions. A denial, silence or unclear scope leaves the simulation in place. Permission for a private trial does not authorize shipping to the public.
- If an approved route exists, review it separately for security, licensing and privacy. Test only the approved features with authorized accounts before considering a versioned release.
