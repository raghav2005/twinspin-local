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
    value.categories.length > 4 ||
    value.categories.some((c) => !defaultOptions.categories.includes(c))
  )
    throw Error('Choose a direction and at least one valid category.')
  return { direction: value.direction, categories: [...new Set(value.categories)] }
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
      this.preview = undefined
      if (!this.state.schedule.demo) this.pause()
      this.save()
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
      const plan = await scan(pair, clean, this.report, ctrl.signal)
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
      const plan = approved?.plan || (await scan(pair, options, this.report, ctrl.signal))
      entry.warnings = plan.warnings.length
      const selected = chosen || (mode === 'exact' ? exactOnly(plan) : new Map<string, number>())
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
