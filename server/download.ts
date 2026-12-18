import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { offlineName } from '../src/filters'
import { norm, type Library } from '../src/sync'

// The playlist name is a constant. Never evaluate browser-provided AppleScript.
export const downloadScript = `on run argv
 set expectedCount to (item 1 of argv) as integer
 tell application "Music"
  set matchedLists to (every user playlist whose name is "${offlineName}")
  if (count of matchedLists) is not 1 then error "Playlist unavailable"
  set selectedList to item 1 of matchedLists
  if (count of tracks of selectedList) is not expectedCount then error "Playlist still syncing"
  download selectedList
 end tell
 return "requested"
end run`
export function offlineCount(lib: Library) {
  const found = lib.playlists.filter((p) => norm(p.name) === norm(offlineName))
  if (found.length !== 1 || found[0].readOnly || found[0].public || !found[0].tracks.length)
    throw Error('Wait for one private Twinspin offline playlist with songs, then retry.')
  return found[0].tracks.length
}
export async function downloadMusic(
  count: number,
  run: (script: string, count: string) => Promise<string> = async (script, n) =>
    (await promisify(execFile)('/usr/bin/osascript', ['-e', script, n], { timeout: 90000 })).stdout,
) {
  if (!Number.isSafeInteger(count) || count < 1) throw Error('No tracks to download.')
  try {
    const reply = await run(downloadScript, String(count))
    if (reply.trim() !== 'requested') throw Error()
    return { requested: count }
  } catch {
    throw Error(
      'Music did not confirm the request. Check Automation permission, Sync Library, the playlist count and available storage. You can also select Download in Music.',
    )
  }
}
