import { editions } from './reconcile'
import { filterOptions, type Filter } from './filters'
import { categories, type Category, type Direction, type Media, type Options, type Service } from './sync'
export type Route = { apple?: string; spotify?: string; direction: Direction | 'off' }
export type Rules = Filter & {
  strict?: boolean
  version?: (typeof editions)[number]
  conflicts?: 'merge' | 'respect' | 'review'
  incremental?: boolean
  verify?: boolean
  routes?: Route[]
  onlyLinked?: boolean
  directions?: Partial<Record<Category, Direction>>
  limit?: number
  allowNew?: boolean
  allowPublic?: boolean
}
export type Profile = { name: string; options: Options; demo: boolean }
export type Memory = Record<string, Media>
export const matchKey = (to: Service, m: Media) => JSON.stringify([to, m.kind, m.id])
export function rules(o: Options): Rules {
  const direction = (d: unknown) => ['apple', 'spotify', 'both'].includes(String(d)) && typeof d === 'string'
  const ok = (id: unknown) => id === undefined || (typeof id === 'string' && !!id && id.length < 500)
  let seen = new Set<string>()
  if (
    o.routes !== undefined &&
    (!Array.isArray(o.routes) ||
      o.routes.length > 500 ||
      o.routes.some((r) => {
        if (
          !r ||
          (!r.apple && !r.spotify) ||
          !ok(r.apple) ||
          !ok(r.spotify) ||
          (!direction(r.direction) && r.direction !== 'off')
        )
          return true
        for (const k of ['apple', 'spotify'] as const)
          if (r[k]) {
            const key = k + r[k]
            if (seen.has(key)) return true
            seen.add(key)
          }
        return false
      }))
  )
    throw Error('Use each playlist once and check the direction.')
  if (
    o.directions &&
    Object.entries(o.directions).some(([c, d]) => !Object.hasOwn(categories, c) || !direction(d))
  )
    throw Error('Invalid category direction.')
  if (o.limit !== undefined && (!Number.isInteger(o.limit) || o.limit < 1 || o.limit > 5000))
    throw Error('Set an automatic limit between 1 and 5000.')
  return {
    ...filterOptions(o),
    strict: o.strict === true,
    version: o.version && editions.includes(o.version) ? o.version : undefined,
    conflicts: o.conflicts === 'respect' || o.conflicts === 'review' ? o.conflicts : 'merge',
    incremental: o.incremental !== false,
    verify: o.verify !== false,
    routes: o.routes?.map(({ apple, spotify, direction }) => ({ apple, spotify, direction })),
    directions: o.directions,
    onlyLinked: o.onlyLinked === true,
    limit: o.limit ?? 50,
    allowNew: o.allowNew === true,
    allowPublic: o.allowPublic === true,
  }
}
