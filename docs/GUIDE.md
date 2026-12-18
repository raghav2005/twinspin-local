# Twinspin field guide

Start with Demo, then connect the two services on your host. The default merges both collections. If Apple has A and B and Spotify has B and C, both should end up with A, B and C after you approve the available matches. Existing favorites and likes stay put. Ordinary library songs remain separate. Never paste credentials into a public issue.

## 0.3.0 · Profiles and playlist controls

Choose Profiles & sync rules on Sync or Schedule. Save a named set of rules, select individual playlists, pair different names by ID and override direction by category or pair. Link both sides to follow renames. Select Only sync selected playlists to exclude future lists. Load a profile before saving your schedule. Profiles are local and grouped by demo or live mode.

Search the destination catalog on a preview row. Confirming a manual choice saves its mapping on this computer. Changing accounts resets remembered matches. Live auto-add holds new lists, public or unknown visibility lists and runs above 50 eligible additions for review by default. Change those settings separately from the manual preview. The isolated demo is exempt from live limits.

## 0.4.0 · Artists, filters and offline listening

Reconnect Spotify to grant artist follow access. Artist matches need review. Apple favorite albums can be saved on Spotify. If Apple omits favorite flags, outbound coverage may be incomplete. Keep Albums off to export only favorite albums. Release formats use available metadata and title hints. Date filters use available addition dates, in UTC, and skip unknown dates. Exclusions match whole artist credits or titles, one per line.

Enable Prepare offline favorites, preview and approve. In Apple Music and Spotify, open Twinspin · Offline favorites and select Download on every device. Streaming subscriptions and space are required. Twinspin cannot download protected audio or control the device’s offline switch. A named smart list also collects the filtered union of favorites on both sides. These lists only grow, regardless of the main direction. New playlists can inherit descriptions. Existing names, artwork and visibility stay intact. Provider APIs do not offer symmetric cover editing.

## 0.5.0 · Conflict choices and verification

Keep Merge again to preserve the union. Respect removal suppresses an addition previously seen on its destination. Ask before restoring puts that conflict in review. This uses observed membership and accepted additions, so temporary provider omissions can also appear as conflicts. Nothing is deleted.

Strict matching requires review without matching codes. Edition preferences rank available suggestions and preserve exact-code priority. Incremental matching refreshes library membership while caching successful catalog responses for a day. Turn it off for a fresh catalog search. Safe reads retry transient failures. Following an interrupted write, resume with a new preview so only missing items are proposed. History shows how many accepted changes a follow-up read confirmed. Some provider changes take time.
