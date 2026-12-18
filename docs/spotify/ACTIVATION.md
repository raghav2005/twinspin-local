# Standard sign-in activation and rollback

Use this runbook after Spotify grants the organization approval for this product, client, distribution method and feature set. A check passing locally is not an approval. The v1.2.0 public release has no shared client. Standard sign-in needs a later build.

## What the switch does

`server/spotify-release.json` is the release configuration. The source includes exactly four fields. **approved** is false and the other three strings are empty. All other shapes fail validation. There is no environment flag, browser setting, remote configuration service or hidden review password that activates the installed app.

| Field | Value in an authorized build |
| --- | --- |
| `approved` | Boolean true after the operator has verified the decision and conditions |
| `clientId` | The authorized 32-character OAuth public client identifier, never a secret |
| `operator` | Verified name of the organization responsible for the release |
| `contact` | Monitored public contact email included with the operator in Accounts |

The identifier must be visible to the user’s OAuth client. Do not publish it until Spotify has confirmed distribution for this open-source PKCE design. If the decision requires a confidential backend, this build cannot satisfy that condition. Keep the switch disabled. Do not put a secret into the source, release manifest, worker, browser or CI.

## Prepare an approved release

1. Retain the written decision privately. Match the dashboard identifier, requested scope set, approved features, registered redirect URI, operator, branding, support contact and notices. Confirm that the required service works with a direct public client. Verify review conditions against [the policy checklist](POLICY-REVIEW.md).
2. Restrict any disallowed features in the worker and UI. Update the three connection choices as needed. Update notices with verified operator details. If terms change, update the version in `src/spotifyAccess.ts` and the smoke test. Review the handling of existing users and consent again.
3. Set only the fields above. Run `npm ci` and `npm run spotify:check -- --ready`. The readiness check correctly exits with an error on the unconfigured public build. It validates the shape of the release configuration, not the state of Spotify’s dashboard.
4. Run `npm run verify`, `npm run test:browser` and `WEBKIT=1 npm run test:browser`. Build the ZIP with `npm run package`, then the Mac image with `npm run mac` on Apple silicon. Record new evidence and regenerate the pack. See [testing instructions](../TESTING.md).
5. Perform the separate [live validation](REVIEW.md#live-checks-to-complete-separately). Use Spotify Free and Premium accounts outside the Personal test allowlist only once authorized. Verify the app name and scopes on Spotify’s real consent screen. Check reauthorization with the same account and rejection of another account. Verify backups, disconnect cleanup, scope denial and expired access handling.
6. Update the version, release notes, screenshots, documentation and checksums. Publish a new tagged build only after the test matrix passes on main. Check the published files as described in [release instructions](../ARCHITECTURE.md#release-process). Existing local installs do not change automatically.

## If approval changes or is withdrawn

Disable access in the Spotify dashboard or contact Spotify immediately if credentials or the use case are compromised. Restore the original disabled configuration in a new patch release. The worker refuses Standard requests if the release’s client no longer matches the saved Standard session. Explain to users how to pause jobs, disconnect locally and revoke at Spotify. Already-installed offline copies cannot be remotely patched. Never silently fall back to someone else’s credentials, convert the Standard registration to Advanced or reuse a rejected app to work around review.

Preserve relevant non-personal incident facts and the decision history privately. Re-run all gates on the disabled build and verify that demo, Advanced and file modes still work for eligible users.
