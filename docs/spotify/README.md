# Spotify Business application pack

**Twinspin Local v1.3.0 · 18 December 2026 · Prepared for review, not submitted**

Start here if you maintain Twinspin. If you are installing it, use [the local setup guide](../LOCAL.md#spotify). You do not need to apply for Business access to use the demo, files or an authorized Personal app.

For an individual maintainer, the [separate Spicetify inquiry](SPICETIFY-REQUEST.md) contains a public routing question and a draft private message. It remains unsent. The [sample connector](../CONNECTORS.md) is the only desktop extension option in the app. The Business application concerns the official Web API.

## Decision and eligibility

The goal is for an individual Spotify Free or Premium listener to install Twinspin on their own computer, authorize library access and use a local scheduler without an individual invitation. The public release ships with Standard sign-in disabled. No credentials, tenant, official partnership or approval are implied.

Spotify’s [Business page](https://developer.spotify.com/business) currently lists registered companies or organizations with a public product as eligible. Spotify verifies the organization and reviews the use case. The [December 2026 changes](https://developer.spotify.com/personal/documentation/web-api/references/changes/december-2026) removed the former audience threshold. Public source code does not establish business eligibility. If you have no qualifying organization, keep the current release and use Personal or file access. Do not enter invented registration or audience figures.

## What to do in order

1. **Confirm the legal applicant.** Use an organization you can represent. Complete the [private worksheet](APPLICANT.md) outside Git. Decide who will monitor privacy, support and security requests. Verify current requirements on Spotify’s site.
2. **Prepare the public product.** The [repository](https://github.com/raghav2005/twinspin-local), [release](https://github.com/raghav2005/twinspin-local/releases/tag/v1.3.0), [privacy notice](../../PRIVACY.md), [user terms](../../TERMS.md) and [security information](../../SECURITY.md) describe the software. Before submission, identify the real operator publicly, add a monitored private contact, and have the operator review these documents for its jurisdiction. If the dashboard requires a domain or webpage beyond GitHub, use a public page controlled by the applicant. Hosting documentation does not require hosting the worker.
3. **Set up one Spotify application for the product.** Sign in to the [developer dashboard](https://developer.spotify.com/dashboard) using an account the applicant controls. Use an existing appropriate Twinspin app if available. If creating a Personal app first, the owner needs Premium. Select Web API and register `http://127.0.0.1:4783/` including the final slash. Use a separate test installation for your own authorized checks. Never commit a secret, upload keys to CI or send an account password to a reviewer.
4. **Run a private preflight.** Review [scope and endpoint use](PERMISSIONS.md), reproduce the [walkthrough](REVIEW.md) and do the real-device checks you can legally perform. The enclosed recording shows the public demo and disabled Standard option. If Spotify requests real consent screens, capture those with an authorized test account and redact identifiers before sharing privately.
5. **Apply.** Open [Spotify Business](https://developer.spotify.com/business) and select the application action. Complete business verification directly with Spotify. Adapt the [draft responses](APPLICATION.md) to the actual questions, product and word limits. Declare all features and request guidance on the [open policy questions](POLICY-REVIEW.md). Only upload the materials Spotify requests. The pack is a preparation aid, not a form submitted on your behalf.
6. **Wait for a written decision.** Keep Standard disabled during review. Record the decision and any conditions in the organization’s private records. Address restrictions in code, tests and notices before activation. If declined, keep supported alternatives available and respond through the dashboard.
7. **After approval**, follow the [activation and rollback runbook](ACTIVATION.md). The tagged 1.3.0 build will stay unchanged. Standard needs a new verified release. No user should edit their installation to claim approval.

## Contents and distribution

| File | Intended reader | Purpose |
| --- | --- | --- |
| [APPLICANT.md](APPLICANT.md) | Authorized representative | Blank worksheet for organization facts and dashboard entries |
| [APPLICATION.md](APPLICATION.md) | Applicant and product reviewer | Draft product summary, expected use, data sharing, volume and security answers |
| [PERMISSIONS.md](PERMISSIONS.md) | Technical reviewer | OAuth flow, scope justifications, endpoint map, retention and failure handling |
| [POLICY-REVIEW.md](POLICY-REVIEW.md) | Applicant and counsel | Decisions to obtain before enabling Standard |
| [REVIEW.md](REVIEW.md) | Product reviewer | Safe demo, screenshots, walkthrough video and live validation plan |
| [ACTIVATION.md](ACTIVATION.md) | Release maintainer | Checks, activation, verification and rollback |

The review ZIP includes the above files, evidence, user documentation and public policies. It contains no executable, credentials or applicant-specific information. Download the separate app to run the demo. Use `npm run spotify:pack` in a source checkout to rebuild the review ZIP from the published allowlist. Completed worksheets and verification documents belong outside the repository.
