# Desktop simulation and local imports

[Return to setup](LOCAL.md#spotify) · [Credits and source references](../CREDITS.md) · [Draft permission inquiry](spotify/SPICETIFY-REQUEST.md)

## Try the Spicetify option

1. In an unconnected host browser, open **Connect accounts** and choose either Free or Premium. Choose **Spicetify → Desktop preview**. The option is visible on the host while selecting a source. Leave existing accounts connected if you already use them. Use a temporary demo installation to explore setup separately.
2. Choose **Preview sample merge**. Check that the proposed actions include two additions to Apple Music and two to Spotify. An uncertain edition stays out of the selection.
3. Choose **Merge sample favorites**. The worker verifies the four sample additions and scans again. Zero remaining exact matches demonstrates that the same additions would not be proposed twice. **Restart sample** starts from the original fixture.
4. Try **Simulate offline** and **Reconnect sample**. These model an unavailable desktop and a fresh scan. **Import music files** opens the reader for existing backups.

No live Spicetify access is included. Spotify has not authorized this proposal. The preview needs no Spotify installation, client ID or provider sign-in. It does not open Spotify, alter its files, inspect other processes, collect session details or create an extension listener. It cannot keep real Spotify Free accounts synchronized. A paired iPhone can control ordinary Twinspin jobs. Account setup is reserved for the host computer.

## Use an existing local backup

Choose **Import my data**. Use music you have permission to transfer from one account and one export at a time. Select unzipped files together. Limits are 100 files, 25 MB combined and 100,000 items including lists. Text files should be UTF-8. Do not upload credentials, payment information or a full archive.

| Input | How Twinspin interprets it |
| --- | --- |
| Spotify Account Data | YourLibrary.json and one or more Playlist JSON parts. Use listening history separately in Library. |
| Data Porter JSON | A nested library with tracks, albums and artists, plus top-level playlists with track items. Profiles, searches and playback history are omitted. A playlists-only file with the same layout as Spotify works too. |
| Exportify Liked Songs | Use **liked_songs.csv**, **Liked Songs.csv** or **liked-songs.csv**, ignoring capitalization. The track columns are **Track Name** and **Artist Name(s)**. |
| Exportify playlist | Other track CSVs become playlists named after the filename without its extension. Rename a playlist called Liked Songs before selecting it if it is an ordinary playlist. |
| Exportify saved albums | Use **Album Name** and **Album Artist Name(s)** without a Track Name column. The file can be selected together with one likes CSV and multiple playlist CSVs. |

Inspect the filename roles, counts and **Browse music & export CSV** before confirming. To correct a role, rename the file and select the complete set again. Combining more than one library, duplicate liked-song files or duplicate saved-album files is refused. An omitted collection is unknown. The list of manual Spotify actions may include things you already have.

Twinspin preserves track order and intentional repeats in the imported snapshot. It collapses repeated library IDs, skips unsupported entries and builds Spotify links only from validated URIs. It ignores recording identifiers and links provided by the file for automatic matching. Saved files do not grant Spotify access. Schedules using imported data stay preview-only. See [refresh and replacement](LOCAL.md#spotify-free-without-an-invitation) before replacing a copy. Export backups first.

### Example CSV

Save this sample as **liked_songs.csv** to preview two likes. Saving it as **Evening.csv** imports a playlist instead.

```csv
Track Name,Artist Name(s)
"Blue, Again",Sample Ensemble
Paper Boats,Example Trio
```

## Connector contract

The version 1 in-process interface accepts a library reader, an availability callback, explicit supported collections and optional search and addition operations. The worker checks availability and scope at operation time. It refuses unknown versions, unsupported collections, missing operations and offline requests. No removal method is exposed. A host-only, paired request can choose three fixed simulation modes. It cannot supply a library, code, target URL or real provider. Each call uses fresh fixtures and discards them after reporting results. The ordinary demo, vault, live providers and scheduler remain separate.

The connector is a test harness for capability discovery. Its read, search and add indicators describe the sample source only. Future live work requires written scope, separate security review and testing with permitted accounts. There is no configuration flag to turn this build into a live extension.
