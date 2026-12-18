# Security and incident response

Twinspin Local is a personal worker installed under one OS account. Keep it on loopback. Only enable the separate HTTPS interface for a private network and devices you trust. Host and Origin validation, a bearer session and host-only account management are separate checks. A paired phone still has authority to approve additions. This is not a multi-tenant server.

## Reporting a concern

Do not post tokens, pairing codes, exports, music metadata, private keys, screenshots of dashboards or working attack instructions publicly. If GitHub offers **Report a vulnerability** on the repository’s Security tab, use that private channel. Otherwise open a minimal issue asking the maintainer for a private reporting channel. Give the release number, operating system and a description of the impact. Use invented data for reproduction.

## If a device, token or export is exposed

1. Pause jobs. If a device is missing, revoke access at [Spotify](https://www.spotify.com/account/apps/) and in Apple’s account controls from a trusted device.
2. On the host, sign out all paired browsers. Pair afresh. Disconnect affected services, revoke Shortcut access and replace compromised MusicKit keys or certificates through their issuers. A client ID on its own is an identifier. A client secret or signing key must never be in this repository.
3. Review the destination accounts before making further changes. Remove any exposed downloads, copies of the vault and backups you control. A portable vault copied with its key is readable to whoever has both. Closing a tab leaves the service running.
4. Use a clean install if compromise of the OS account is possible. Reconnect and start with a small preview. Do not enable automatic writes until the results are verified.

## Release operators

Support the latest published stable version. Verify official checksums and the matching source tag. The Mac app is ad-hoc signed and is not notarized. A checksum served alongside an asset checks integrity but cannot prove who produced a compromised release. Keep dependency locks and pinned CI actions under review. The release workflow needs write access only in the release job. Never give CI a user’s music credentials or business verification documents.

For a reported incident, identify affected builds, disable further distribution of affected builds where appropriate, coordinate with issuers, document containment and notify affected parties and providers as applicable. A disabled new build cannot recall an installed copy. Use the provider dashboard to suspend access when necessary. Follow the current [Spotify Developer Terms](https://developer.spotify.com/terms) and the organization’s response obligations.
