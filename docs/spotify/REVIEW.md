# Reviewer walkthrough

**Public test build v1.4.0** runs on the reviewer’s own computer. No account, subscription, hosted test site or provider password is needed to reproduce the demo. The sample workflow is not evidence of live Spotify authorization. Standard sign-in remains disabled pending approval.

[Watch or download the demo](evidence/demo.webm) · [Download the app](https://github.com/raghav2005/twinspin-local/releases/tag/v1.4.0) · [Source at this version](https://github.com/raghav2005/twinspin-local/tree/v1.4.0)

## Reproduce the recording

1. Download the compiled application ZIP and matching checksum. Verify it, unpack it, open a terminal in the extracted folder and run `npm start` with Node 22.12 or later. Alternatively, use the Apple silicon DMG or [build the source](../../README.md). Use a fresh OS account or a separate test directory if you already run Twinspin.
2. Open `http://127.0.0.1:4783/` and pair with the printed code. Keep it private. The recording begins after pairing. Check the Demo mode label and the two-way direction.
3. Choose **Connect accounts → No, Spotify Free**. Standard is unavailable. The file route and Advanced route remain visible. Choose Spicetify, preview the sample merge, then merge four sample additions. This leaves both real accounts and the main demo unchanged. Choose Advanced to inspect the loopback callback, optional permissions, privacy notice, user terms and transfer choice. Leave the credentials blank and close the dialog.
4. Choose **Preview sync**. This fixture has 20 proposals with 18 matched, one to review and one skipped. Inspect both destination labels. The matched items are preselected. The ambiguous item stays unselected unless you choose a version.
5. Select **Review demo sync** and check the grouped destinations. Select **Run demo sync**. Expect 18 sample additions. Existing items stay in place. A new preview has no further preselected additions.
6. Open **Schedule**. Check that the initial schedule is paused and preview-only is the default. Select demo libraries and preview only. Enable Watch for library changes, save and select Add a demo like. The recording shows the queued comparison and pauses it. To let it run, wait 30–45 seconds and inspect History before pausing.
7. To inspect the import flow, choose a synthetic file as described below. To inspect teardown, select **Remove import** and confirm. For a connected provider the corresponding host action is **Disconnect**. Stopping the foreground worker with Control-C ends this session. No demo writes are sent to a music service.

## Captured evidence

| Screen | What to look for |
| --- | --- |
| [01 · Home](evidence/01-home.png) | Two-way direction and the separate music categories |
| [02 · Connection methods](evidence/02-methods.png) | Free choice, disabled Standard sign-in and file import |
| [09 · Desktop simulator](evidence/09-connector.png) | Four verified additions in a disposable sample pair |
| [03 · Permission choices](evidence/03-permissions.png) | Optional features, local notices and unchecked consent |
| [04 · Preview](evidence/04-preview.png) | Matched, review and skipped states |
| [05 · Confirmation](evidence/05-confirm.png) | Destination groups before the first write |
| [06 · Result](evidence/06-result.png) | Additions applied to the in-memory samples |
| [07 · Schedule](evidence/07-schedule.png) | Paused background job |
| [10 · Change queue](evidence/10-queue.png) | A demo like triggers a local comparison with preview-only permissions |
| [08 · Mobile width](evidence/08-phone.png) | Responsive layout at 390 pixels, simulated in a browser |

The recording uses the compiled interface and a dedicated temporary worker. The evidence script blocks all browser requests outside the test worker. It never records a pairing code or real account. Reproduce from source with Chrome installed by running `npm ci`, `npm run build`, `npx playwright install ffmpeg` and `npm run spotify:evidence`. Review generated files before including them in an application.

## Optional input fixture

Save the following text as `YourLibrary.json` and select it through **Import my data**. The sample is fictional. Missing playlist contents should generate a notice. Use **Browse music & export CSV** to inspect the entries. Confirming the import stores the sample locally. Apple Music authorization is only needed if you want to compare against a real Apple library.

```json
{
  "tracks": [{"track": "Far Lanterns", "artist": "Sample Band"}],
  "albums": [{"album": "Demo Record", "artist": "Sample Band"}],
  "artists": [{"name": "Sample Band"}]
}
```

## Live checks to complete separately

Use authorized test accounts and a disposable library. Avoid public playlists and leave removals off. With a permitted Advanced client, check consent denial, return to the loopback redirect, profile authorization, data reads, one reviewed addition in each direction, Apple favorite visibility, token renewal, paired phone controls and disconnect. After Business approval, repeat with a Free account that is not on the Personal allowlist and a Premium account. Verify the actual granted scopes, limits, callback and renewal dates. Confirm no Spotify music download is offered to Free listeners. Do not send test credentials by email or include them in a recording.

For any real review, provide only what Spotify requests through its official channel. If the reviewer requests an additional private build, document how it differs from the public release.
