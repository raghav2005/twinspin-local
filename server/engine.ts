import { journal, mark, verifyWrites } from '../src/reconcile'
import { rules, matchKey, type Profile } from '../src/rules'
import { libraryList, norm, categories } from '../src/sync'
import { randomUUID } from 'node:crypto'
import {
  apply,
  code,
  defaultOptions,
  scan,
  type Options,
  type Pair,
  type Plan,
  type Selection,
} from '../src/sync'
import { intervals, type Run, type Schedule } from '../src/contracts'
import type { State } from './vault'

export function readOptions(value: Options): Options {
  if (
    !value ||
    !['apple', 'spotify', 'both'].includes(value.direction) ||
    !Array.isArray(value.categories) ||
    !value.categories.length ||
    value.categories.length > Object.keys(categories).length ||
    value.categories.some((c) => !Object.hasOwn(categories, c))
  )
    throw Error('Choose a direction and at least one valid category.')
  return { ...rules(value), direction: value.direction, categories: [...new Set(value.categories)] }
}
export function exactOnly(plan: Plan): Selection {
  const selected: Selection = new Map()
  for (const c of plan.changes) {
    const id = code(c.source)
    if (
      c.status !== 'ready' ||
      !id ||
      c.createOnly ||
      c.source.partial ||
      !c.candidates[0] ||
      code(c.candidates[0]) !== id
    )
      continue
    if (c.candidates.filter((m) => code(m) === id).length === 1) selected.set(c.key, 0)
  }
  return selected
}

type Preview = { id: string; plan: Plan; pair: Pair; options: Options; demo: boolean; until: number }
export class Engine {
  busy = ''
  private preview?: Preview
  private abort?: AbortController
  constructor(
    readonly state: State,
    readonly save: () => void,
    readonly providers: (demo: boolean) => Pair,
    readonly now = Date.now,
  ) {
    if (state.writing) {
      this.pause()
      const prior = state.writing
      delete state.writing
      this.record({ ...prior, error: 'Interrupted while writing. Verify both libraries and scan again.' })
    }
  }
  get connected() {
    return { apple: !!this.state.credentials.apple, spotify: !!this.state.credentials.spotify }
  }
  assertIdle() {
    if (this.busy) throw Error('Another operation is running. Wait for it to finish.')
  }
  private assertMode(demo: boolean) {
    if (typeof demo !== 'boolean' || (!demo && !(this.connected.apple && this.connected.spotify)))
      throw Error('Connect both accounts first.')
  }
  private record(entry: Run) {
    this.state.history = [entry, ...this.state.history].slice(0, 50)
    this.save()
  }
  pause() {
    this.state.schedule.enabled = false
    this.state.schedule.next = null
  }
  async account(task: () => Promise<void>) {
    this.assertIdle()
    this.busy = 'Updating accounts'
    try {
      await task()
      delete this.state.memory
      delete this.state.journals
      this.preview = undefined
      if (!this.state.schedule.demo) this.pause()
      this.save()
    } finally {
      this.busy = ''
    }
  }
  profile({ name, options, demo }: Profile, remove = false) {
    this.assertIdle()
    if (typeof name !== 'string' || !name.trim() || name.length > 70 || typeof demo !== 'boolean')
      throw Error('Enter a short profile name.')
    const list = (this.state.profiles || []).filter((p) => p.name !== name || p.demo !== demo)
    if (!remove) list.push({ name, demo, options: readOptions(options) })
    this.state.profiles = list
    this.save()
  }
  async lists(demo: boolean) {
    this.assertIdle()
    this.assertMode(demo)
    this.busy = 'Looking up playlists'
    try {
      const pair = this.providers(demo)
      const get = async (s: 'spotify' | 'apple') =>
        (await pair[s].read(['playlists'], this.report, new AbortController().signal)).playlists
          .filter((p) => !p.readOnly && norm(p.name) !== norm(libraryList))
          .map(({ name, id }) => ({ name, id }))
      return { spotify: await get('spotify'), apple: await get('apple') }
    } finally {
      this.busy = ''
    }
  }
  async search(id: string, key: string, query: string) {
    this.assertIdle()
    const p = this.preview,
      c = p?.plan.changes[Number(key)]
    if (
      !p ||
      p.id !== id ||
      p.until <= this.now() ||
      !c ||
      c.key !== key ||
      c.createOnly ||
      typeof query !== 'string' ||
      !query.trim() ||
      query.length > 180
    )
      throw Error('Check your search or refresh this preview.')
    this.busy = 'Looking up alternatives'
    try {
      const found = await p.pair[c.to].search(
        { kind: c.source.kind, id: '', name: query.trim(), artist: '' },
        new AbortController().signal,
      )
      for (const m of found)
        if (m.kind === c.source.kind && m.id && !m.unavailable && !c.candidates.some((a) => a.id === m.id))
          c.candidates.push(m)
      if (c.candidates.length && c.status === 'skipped') c.status = 'review'
      return c
    } finally {
      this.busy = ''
    }
  }
  configure(input: Schedule) {
    this.assertIdle()
    if (input?.enabled === false) {
      this.pause()
      this.save()
      return
    }
    const options = readOptions(input)
    this.assertMode(input.demo)
    if (
      input.enabled !== true ||
      !intervals.some((h) => h === input.hours) ||
      !['review', 'exact'].includes(input.mode)
    )
      throw Error('Invalid schedule.')
    this.state.schedule = {
      ...options,
      enabled: true,
      mode: input.mode,
      demo: input.demo,
      hours: input.hours,
      next: this.now() + input.hours * 3600000,
    }
    this.save()
  }
  private report = (s: string) => {
    this.busy = s
  }
  cancel() {
    this.abort?.abort()
  }
  private journal(demo: boolean) {
    const book = ((this.state.journals ??= {})[String(demo)] ??= journal())
    for (const [key, v] of Object.entries(book.cache)) if (v.until < Date.now()) delete book.cache[key]
    book.cache = Object.fromEntries(Object.entries(book.cache).slice(-3000))
    return book
  }
  async inspect(options: Options, demo: boolean) {
    this.assertIdle()
    this.assertMode(demo)
    const clean = readOptions(options)
    const pair = this.providers(demo)
    const ctrl = new AbortController()
    this.abort = ctrl
    this.busy = 'Reading libraries'
    this.preview = undefined
    try {
      const plan = await scan(
        pair,
        clean,
        this.report,
        ctrl.signal,
        this.state.memory?.[String(demo)],
        this.journal(demo),
      )
      this.save()
      const id = randomUUID()
      this.preview = { id, plan, pair, options: clean, demo, until: this.now() + 1800000 }
      return { id, plan }
    } finally {
      ctrl.abort()
      this.abort = undefined
      this.busy = ''
    }
  }
  async approve(id: string, entries: [string, number][]) {
    this.assertIdle()
    const current = this.preview
    if (!current || current.id !== id || current.until <= this.now())
      throw Error('Preview changed or expired. Please scan again.')
    if (!Array.isArray(entries) || !entries.length) throw Error('Select an addition first.')
    const chosen: Selection = new Map(entries)
    for (const [key, pick] of chosen) {
      const change = current.plan.changes[Number(key)]
      if (
        !change ||
        change.key !== key ||
        !Number.isInteger(pick) ||
        !change.candidates[pick] ||
        change.status === 'skipped'
      )
        throw Error('Invalid selection.')
    }
    this.preview = undefined
    return this.perform('manual', current.options, current.demo, current, chosen)
  }
  async tick() {
    const s = this.state.schedule
    if (this.preview && this.preview.until <= this.now()) this.preview = undefined
    if (this.busy || !s.enabled || s.next === null || this.now() < s.next) return
    return this.run('timer')
  }
  async run(trigger: 'timer' | 'now' = 'now') {
    this.assertIdle()
    const s = this.state.schedule
    if (!s.enabled) throw Error('Enable a schedule first.')
    this.assertMode(s.demo)
    s.next = this.now() + s.hours * 3600000
    this.save()
    return this.perform(trigger, s, s.demo)
  }
  private async perform(
    trigger: Run['trigger'],
    options: Options,
    demo: boolean,
    approved?: Preview,
    chosen?: Selection,
  ) {
    const mode = trigger === 'manual' ? 'approved' : this.state.schedule.mode
    const entry: Run = {
      trigger,
      demo,
      direction: options.direction,
      mode,
      when: this.now(),
      count: 0,
      pending: 0,
      warnings: 0,
    }
    const ctrl = new AbortController()
    this.busy = 'Comparing libraries'
    try {
      const pair = approved?.pair || this.providers(demo)
      const plan =
        approved?.plan ||
        (await scan(
          pair,
          options,
          this.report,
          ctrl.signal,
          this.state.memory?.[String(demo)],
          this.journal(demo),
        ))
      entry.warnings = plan.warnings.length
      const selected = chosen || (mode === 'exact' ? exactOnly(plan) : new Map<string, number>())
      if (!chosen && !demo) {
        for (const c of plan.changes)
          if (
            (c.target.public && !options.allowPublic) ||
            (c.target.listName && !c.target.listId && !options.allowNew)
          )
            selected.delete(c.key)
        if (selected.size > (options.limit ?? 50)) {
          selected.clear()
          entry.warnings++
        }
      }
      entry.pending = plan.changes.length
      if (selected.size) {
        // Consume outstanding plans before the first write, also across crashes.
        this.preview = undefined
        this.state.writing = entry
        this.save()
        await apply(pair, plan, selected, this.report, (count) => {
          entry.count = count
          this.save()
        })
        const book = this.journal(demo)
        for (const c of plan.changes)
          if (selected.has(c.key)) book.seen[mark(c.to, c.target, c.source)] = true
        if (options.verify !== false) {
          this.report('Verifying destination libraries')
          try {
            entry.confirmed = await verifyWrites(pair, plan, selected, ctrl.signal)
            if (entry.confirmed < entry.count) entry.warnings++
          } catch {
            entry.warnings++
            entry.confirmed = 0
          }
        }
        if (chosen) {
          const saved = ((this.state.memory ??= {})[String(demo)] ??= {})
          for (const [key, index] of chosen) {
            const c = plan.changes[+key]
            if (c.source.id && !c.createOnly && (index > 0 || c.status === 'review'))
              saved[matchKey(c.to, c.source)] = c.candidates[index]
          }
        }
      }
      entry.pending = Math.max(0, entry.pending - entry.count)
    } catch (err) {
      const message = err instanceof Error ? err.message : ''
      entry.error =
        /^(Spotify|Apple Music|Apple developer|Apple did not|Unexpected music|Incomplete library|Could not determine|Could not verify)/.test(
          message,
        )
          ? message.slice(0, 200)
          : 'Sync interrupted. Check your network and accounts, then scan again.'
      if (this.state.writing || /expired|denied access|authorization failed/.test(entry.error)) this.pause()
    } finally {
      ctrl.abort()
      delete this.state.writing
      this.busy = ''
      this.record(entry)
    }
    return entry
  }
}
