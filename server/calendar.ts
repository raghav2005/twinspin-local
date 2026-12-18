import type { Schedule } from '../src/contracts'
import { execFile } from 'node:child_process'
export function calendar(s: Schedule) {
  const { time, quietFrom, quietTo, weekdays } = s
  if (
    [time, quietFrom, quietTo].some(
      (t) => t !== undefined && t !== '' && !/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(t),
    ) ||
    (weekdays &&
      (!Array.isArray(weekdays) || weekdays.some((i) => !Number.isInteger(i) || i < 0 || i > 6))) ||
    !!quietFrom !== !!quietTo ||
    (quietFrom && quietFrom === quietTo)
  )
    throw Error('Check calendar and quiet hours.')
  return {
    time,
    quietFrom,
    quietTo,
    weekdays,
    startup: s.startup === true,
    wake: s.wake === true,
    notify: s.notify === true,
  }
}
export function quiet(s: Schedule, now: number) {
  const date = new Date(now),
    clock = [date.getHours(), date.getMinutes()].map((x) => String(x).padStart(2, '0')).join(':')
  const { quietFrom: a, quietTo: b } = s
  return !!(a && b && (a < b ? clock >= a && clock < b : clock >= a || clock < b))
}
export function due(s: Schedule, now: number) {
  if (!s.time) return now + s.hours * 3600000
  const [h, m] = s.time.split(':').map(Number)
  for (let n = 0; n <= 7; n++) {
    const d = new Date(now)
    d.setDate(d.getDate() + n)
    d.setHours(h, m, 0, 0)
    if (d.getTime() > now && (!s.weekdays?.length || s.weekdays.includes(d.getDay()))) return d.getTime()
  }
  throw Error('Choose a valid day.')
}
export function notify(text: string) {
  if (process.platform === 'darwin')
    execFile(
      '/usr/bin/osascript',
      [
        '-e',
        'on run argv',
        '-e',
        'display notification (item 1 of argv) with title "Twinspin"',
        '-e',
        'end run',
        text,
      ],
      () => {},
    )
}
