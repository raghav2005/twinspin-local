import { type Plan, type Media, type Service, type Category } from './sync'
export type Missing = {
  to: Service
  category: Category
  item: Media
  reason: string
  last: number
  attempts: number
}
export function track(old: Missing[], plan: Plan, now: number) {
  const key = (m: Missing) => JSON.stringify([m.to, m.category, m.item.kind, m.item.id || m.item.name])
  const index = new Map(old.map((m) => [key(m), m]))
  for (const c of plan.changes) {
    const m: Missing = {
      item: c.source,
      to: c.to,
      category: c.target.category,
      reason: c.reason,
      last: now,
      attempts: 1,
    }
    const k = key(m),
      prev = index.get(k)
    if (c.status !== 'skipped') {
      index.delete(k)
      continue
    }
    if (prev) m.attempts = prev.attempts + Number(prev.last !== now)
    index.set(k, m)
  }
  return [...index.values()].sort((a, b) => b.last - a.last).slice(0, 1000)
}
