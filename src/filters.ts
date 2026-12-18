import { norm, type Media } from './sync'
export const kinds = ['album', 'single', 'ep', 'compilation', 'soundtrack'] as const
export type Filter = {
  days?: number
  after?: string
  before?: string
  excludeArtists?: string
  excludeTitles?: string
  clean?: boolean
  formats?: string[]
  smart?: string
  offline?: boolean
  covers?: boolean
  metadata?: boolean
}
export function filterOptions(f: Filter): Filter {
  const { days, after, before, excludeArtists, excludeTitles, formats, smart } = f
  if (
    [after, before].some((s) => s && (!/^\d{4}-\d\d-\d\d$/.test(s) || !Number.isFinite(Date.parse(s)))) ||
    (after && before && after > before) ||
    (days !== undefined && (!Number.isInteger(days) || days < 0 || days > 36500)) ||
    [excludeArtists, excludeTitles, smart].some(
      (s) => s !== undefined && (typeof s !== 'string' || s.length > 4096),
    ) ||
    (smart && smart.length > 70) ||
    (formats && (!Array.isArray(formats) || formats.some((k) => !kinds.some((x) => x === k))))
  )
    throw Error('Check filters, dates and smart playlist name.')
  return {
    days,
    after,
    before,
    excludeArtists,
    excludeTitles,
    formats,
    smart: smart?.trim(),
    offline: f.offline === true,
    clean: f.clean === true,
    metadata: f.metadata === true,
    covers: f.covers === true,
  }
}
export function included(m: Media, o: Filter, now = Date.now()) {
  const skip = (v: string, s?: string) => s?.split('\n').some((x) => x.trim() && norm(x) === norm(v))
  if ((o.clean && m.explicit) || skip(m.artist, o.excludeArtists) || skip(m.name, o.excludeTitles))
    return false
  if (m.kind === 'album' && o.formats?.length && !o.formats.includes(m.format || 'album')) return false
  if (o.days || o.after || o.before) {
    const date = Date.parse(m.added || '')
    if (
      !Number.isFinite(date) ||
      (o.days && date < now - o.days * 86400000) ||
      (o.after && date < Date.parse(o.after)) ||
      (o.before && date >= Date.parse(o.before) + 86400000)
    )
      return false
  }
  return true
}
export function format(name: string, type?: string, count?: number) {
  if (/soundtrack|original score/i.test(name)) return 'soundtrack'
  if (type === 'compilation') return type
  if (/\bEP$/i.test(name) || (type === 'single' && count && count >= 4)) return 'ep'
  return type === 'single' || / - single$/i.test(name) ? 'single' : 'album'
}
export const offlineName = 'Twinspin · Offline favorites'
