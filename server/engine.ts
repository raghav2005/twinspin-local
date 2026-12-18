import { enqueue, stopJob, retry, transient, signature, watchScope, checkInterval } from './watch'
import { track } from '../src/tracker'
import { downloadMusic, offlineCount } from './download'
import { compose, cleanupCandidates, type Mix, type Cleanup, type Tickets } from '../src/studio'
import { restore } from './restore'
import type { Row, Snapshot } from '../src/archive'
import { calendar, due, quiet, notify } from './calendar'
import { journal, mark, verifyWrites } from '../src/reconcile'
import { rules, matchKey, type Profile } from '../src/rules'
import { libraryList, norm, categories } from '../src/sync'
import { randomUUID } from 'node:crypto'
import {
  apply,
  match,
  versionsAgree,
  code,
  defaultOptions,
  scan,
  type Options,
  type Pair,
  type Plan,
  type Selection,
} from '../src/sync'
import { initialSchedule, intervals, type Run, type Schedule } from '../src/contracts'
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
      !versionsAgree(c.source, c.candidates[0]) ||
      c.candidates[0].unavailable ||
      code(c.candidates[0]) !== id
    )
      continue
    if (c.candidates.filter((m) => code(m) === id).length === 1) selected.set(c.key, 0)
  }
  return selected
}

type Preview = { id: string; plan: Plan; pair: Pair; options: Options; demo: boolean; until: number }
export class Engine {
  lan = ''
  busy = ''
  private lastTick?: number
  private baselines = new WeakMap<Schedule, string>()
  private reminded = 0
  get jobs() {
    return [this.state.schedule, ...(this.state.jobs || [])]
  }
  job(name = 'Main') {
    const s = this.jobs.find((s) => (s.name || 'Main') === name)
    if (!s) throw Error('Unknown schedule.')
    return s
  }
  dismiss(name = 'Main') {
    this.state.inbox = this.state.inbox?.filter((x) => (x.schedule.name || 'Main') !== name)
    this.save()
  }
  private ticket?: Tickets & { config: Cleanup; until: number; session: string }
  private preview?: Preview
  private abort?: AbortController
  constructor(
    readonly state: State,
    readonly save: () => void,
    readonly providers: (demo: boolean) => Pair,
    readonly now = Date.now,
  ) {
    if (!state.writing) {
      let dirty = false
      for (const job of this.jobs) if (enqueue(job, this.now(), 'restart')) dirty = true
      if (dirty) this.save()
    }
    if (state.writing) {
      this.pause()
      const prior = state.writing
      delete state.writing
      this.record({ ...prior, error: 'Interrupted while writing. Verify both libraries and scan again.' })
    }
  }
  get connected() {
    return {
      apple: !!this.state.credentials.apple,
      spotify: !!(this.state.credentials.spotify || this.state.spotifyImport),
    }
  }
  assertIdle() {
    if (this.busy) throw Error('Another operation is running. Wait for it to finish.')
  }
  private assertMode(demo: boolean) {
    if (typeof demo !== 'boolean' || (!demo && !(this.connected.apple && this.connected.spotify)))
      throw Error('Connect both accounts first.')
  }
  private permissions(demo: boolean, o: Options) {
    const f = !demo && this.state.credentials.spotify?.features
    if (!f) return
    if (o.categories.includes('artists') && !f.artists)
      throw Error('Reconnect Spotify with artist access or turn off artists.')
    if (o.covers && !f.covers)
      throw Error('Reconnect Spotify with image upload access or turn off cover copying.')
  }
  private record(entry: Run) {
    this.state.history = [entry, ...this.state.history].slice(0, 50)
    this.save()
  }
  pause() {
    for (const s of this.jobs) stopJob(s)
  }
  forgetSpotify() {
    this.state.history = this.state.history.filter((h) => h.demo)
    this.state.profiles = this.state.profiles?.filter((p) => p.demo)
    this.state.jobs = this.state.jobs?.filter((j) => j.demo)
    if (!this.state.schedule.demo) this.state.schedule = structuredClone(initialSchedule)
  }
  async account(task: () => Promise<void>, renew = false) {
    this.assertIdle()
    this.busy = 'Updating accounts'
    try {
      await task()
      this.ticket = undefined
      if (renew) {
        this.preview = undefined
        this.save()
        return
      }
      for (const h of this.state.history) if (!h.demo) delete h.undo
      delete this.state.memory
      delete this.state.missing
      delete this.state.journals
      this.state.snapshots = this.state.snapshots?.filter((s) => s.demo)
      this.preview = undefined
      for (const s of this.jobs) if (!s.demo) stopJob(s)
      this.state.inbox = this.state.inbox?.filter((x) => x.schedule.demo)
      delete this.state.shortcut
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
      (c.to === 'spotify' && p.pair.spotify.file) ||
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
    const name = input?.name ?? 'Main'
    if (typeof name !== 'string' || !name.trim() || name.length > 48)
      throw Error('Enter a short schedule name.')
    if (input?.enabled === false) {
      const s = this.job(name)
      stopJob(s)
      this.save()
      return
    }
    const options = readOptions(input)
    this.assertMode(input.demo)
    this.permissions(input.demo, options)
    if (!input.demo && this.state.spotifyImport && input.watch)
      throw Error('Library watching requires a live connection or demo libraries.')
    if (!input.demo && this.state.spotifyImport && input.mode !== 'review')
      throw Error('Schedules using imported Spotify data are preview only.')
    if (
      input.enabled !== true ||
      !intervals.some((h) => h === input.hours) ||
      !['review', 'exact'].includes(input.mode)
    )
      throw Error('Invalid schedule.')
    const updated: Schedule = {
      ...options,
      ...calendar(input),
      watch: input.watch === true,
      name,
      enabled: true,
      mode: input.mode,
      demo: input.demo,
      hours: input.hours,
      next: due(input, this.now()),
    }
    if (name === 'Main') this.state.schedule = updated
    else this.state.jobs = [...(this.state.jobs || []).filter((s) => s.name !== name), updated]
    this.save()
  }
  private segment?: { label: string; start: number }
  private report = (s: string) => {
    const part = s.match(/^(.+) · (\d+) of (\d+)$/)
    if (!part) {
      this.segment = undefined
      this.busy = s
      return
    }
    if (this.segment?.label !== part[1] || +part[2] === 1)
      this.segment = { label: part[1], start: this.now() }
    const done = +part[2] - 1
    const seconds =
      done > 0 ? Math.round((((this.now() - this.segment.start) / 1000) * (+part[3] - done)) / done) : 0
    this.busy =
      s +
      (seconds >= 2
        ? ' · about ' +
          (seconds >= 60 ? Math.ceil(seconds / 60) + ' min' : seconds + ' sec') +
          ' left in this group'
        : '')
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
  private track(demo: boolean, plan: Plan) {
    const map = (this.state.missing ??= {})
    map[String(demo)] = track(map[String(demo)] ?? [], plan, this.now())
  }
  private snapshot(demo: boolean, scope: Options['categories'], libs: Pick<Snapshot, 'apple' | 'spotify'>) {
    const snap = { when: this.now(), demo, scope, ...libs }
    this.state.snapshots = [snap, ...(this.state.snapshots || [])].slice(0, 8)
    return snap
  }
  async download(input: { demo: boolean; confirm: boolean }) {
    this.assertIdle()
    if (process.platform !== 'darwin' || input.demo !== false || input.confirm !== true)
      throw Error('Use a connected Mac to request offline listening.')
    this.assertMode(false)
    this.busy = 'Checking the offline playlist in Music'
    try {
      const lib = await this.providers(false).apple.read(
        ['playlists'],
        this.report,
        AbortSignal.timeout(150000),
      )
      return await downloadMusic(offlineCount(lib))
    } finally {
      this.busy = ''
    }
  }
  async availability(
    demo: boolean,
    when: number,
    service: 'apple' | 'spotify',
    category: import('../src/sync').Category,
    mediaId: string,
    listId?: string,
  ) {
    this.assertIdle()
    this.assertMode(demo)
    const s = this.getSnapshot(demo, when)
    if (!['apple', 'spotify'].includes(service) || !s.scope.includes(category))
      throw Error('Check the source collection.')
    const rows =
      category === 'playlists' || listId
        ? s[service].playlists.find((p) => p.id === listId)?.tracks
        : s[service][category]
    const source = rows?.find((m) => m.id === mediaId)
    if (!source || source.unavailable) throw Error('Source unavailable for matching.')
    this.busy = 'Checking the other catalog'
    try {
      const to = service === 'spotify' ? 'apple' : 'spotify',
        provider = this.providers(demo)[to],
        signal = AbortSignal.timeout(60000)
      await provider.read([], this.report, signal)
      return match(source, await provider.search(source, signal))
    } finally {
      this.busy = ''
    }
  }
  async inventory(demo: boolean) {
    this.assertIdle()
    this.assertMode(demo)
    this.busy = 'Comparing collections'
    const ctrl = new AbortController()
    this.abort = ctrl
    try {
      const pair = this.providers(demo),
        scope = Object.keys(categories).filter(
          (c) => demo || c !== 'artists' || this.state.credentials.spotify?.features?.artists !== false,
        ) as Options['categories']
      const [apple, spotify] = await Promise.all([
        pair.apple.read(scope, this.report, ctrl.signal),
        pair.spotify.read(scope, this.report, ctrl.signal),
      ])
      const snap = this.snapshot(demo, scope, { apple, spotify })
      this.save()
      return snap
    } finally {
      ctrl.abort()
      this.busy = ''
      this.abort = undefined
    }
  }
  private getSnapshot(demo: boolean, when: number) {
    const s = this.state.snapshots?.find((s) => s.demo === demo && s.when === when)
    if (!s) throw Error('Snapshot expired. Compare again.')
    return s
  }
  async compose(demo: boolean, mix: Mix) {
    this.assertIdle()
    this.assertMode(demo)
    this.busy = 'Matching playlist copies'
    const ctrl = new AbortController()
    this.abort = ctrl
    try {
      const pair = this.providers(demo),
        plan = await compose(pair, this.getSnapshot(demo, mix.when), mix, ctrl.signal),
        id = randomUUID()
      this.preview = { id, plan, pair, demo, options: defaultOptions, until: this.now() + 1800000 }
      return { id, plan }
    } finally {
      this.busy = ''
      this.abort = undefined
      ctrl.abort()
    }
  }
  private async compareCleanup(config: Cleanup, pair: Pair) {
    const { demo, when, category } = config
    if (!['favorites', 'albums'].includes(category)) throw Error('Check the collection.')
    const snap = this.getSnapshot(demo, when),
      signal = AbortSignal.timeout(120000)
    const [apple, spotify] = await Promise.all([
      pair.apple.read([category], this.report, signal),
      pair.spotify.read([category], this.report, signal),
    ])
    const undo = this.state.history
      .find((h) => h.demo === demo && !h.error && h.undo?.some((i) => i.category === category))
      ?.undo?.filter((i) => i.category === category)
      .map((i) => i.id)
    return { ...cleanupCandidates(snap, { apple, spotify }, config, undo), apple, spotify }
  }
  async cleanup(config: Cleanup, session: string) {
    this.assertIdle()
    this.assertMode(config.demo)
    if (!config.demo && this.state.spotifyImport)
      throw Error('Removal review is unavailable for imported Spotify data.')
    this.busy = 'Checking removal candidates'
    this.ticket = undefined
    try {
      const { choices, manual } = await this.compareCleanup(config, this.providers(config.demo))
      const data = { id: randomUUID(), choices, manual }
      this.ticket = { ...data, config, until: this.now() + 300000, session }
      return data
    } finally {
      this.busy = ''
    }
  }
  async remove(id: string, chosen: number[], phrase: string, session: string) {
    this.assertIdle()
    const t = this.ticket
    if (
      !t ||
      session !== t.session ||
      id !== t.id ||
      this.now() >= t.until ||
      !Array.isArray(chosen) ||
      !chosen.length ||
      chosen.length > 40 ||
      new Set(chosen).size !== chosen.length ||
      chosen.some((n) => !Number.isInteger(n) || !t.choices[n]) ||
      phrase !== 'REMOVE ' + chosen.length
    )
      throw Error('Check the confirmation. Select up to 40 items and compare again.')
    this.ticket = undefined
    this.preview = undefined
    const { demo, category } = t.config
    this.assertMode(demo)
    this.busy = 'Rechecking Spotify removals'
    try {
      const pair = this.providers(demo),
        { choices, apple, spotify } = await this.compareCleanup(t.config, pair)
      const items = chosen.map((i) => t.choices[i])
      if (
        !pair.spotify.remove ||
        !items.every((m) => choices.some((x) => x.id === m.id && code(m) === code(x)))
      )
        throw Error('Library changed. No removals sent.')
      this.pause()
      this.snapshot(demo, [category], { apple, spotify })
      this.save()
      const record: Run = {
        demo,
        when: this.now(),
        direction: 'apple',
        trigger: 'manual',
        mode: 'approved',
        count: 0,
        pending: 0,
        warnings: 0,
        details: items.map((m) => 'Removal · ' + m.name + ' · ' + m.artist),
      }
      try {
        await pair.spotify.remove(items)
        record.removed = items.length
      } catch {
        record.error = 'Spotify removal uncertain. Verify before retrying.'
        throw Error(record.error)
      } finally {
        this.record(record)
      }
      return { count: items.length }
    } finally {
      this.busy = ''
    }
  }
  async restore(demo: boolean, rows: Row[]) {
    this.assertIdle()
    this.assertMode(demo)
    if (
      !demo &&
      this.state.credentials.spotify?.features?.artists === false &&
      Array.isArray(rows) &&
      rows.some((r) => r?.service === 'spotify' && r?.category === 'artists')
    )
      throw Error('Reconnect Spotify with artist access to restore follows.')
    this.busy = 'Validating backup against current catalogs'
    const ctrl = new AbortController()
    this.abort = ctrl
    try {
      const pair = this.providers(demo),
        plan = await restore(pair, rows, ctrl.signal),
        id = randomUUID()
      this.preview = { id, plan, pair, demo, options: defaultOptions, until: this.now() + 1800000 }
      return { id, plan }
    } finally {
      ctrl.abort()
      this.busy = ''
      this.abort = undefined
    }
  }
  async inspect(options: Options, demo: boolean) {
    this.assertIdle()
    this.assertMode(demo)
    const clean = readOptions(options)
    this.permissions(demo, clean)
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
        (libs) => this.snapshot(demo, clean.categories, libs),
      )
      this.track(demo, plan)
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
        change.status === 'skipped' ||
        change.status === 'manual' ||
        (change.to === 'spotify' && current.pair.spotify.file)
      )
        throw Error('Invalid selection.')
    }
    this.preview = undefined
    return this.perform('manual', current.options, current.demo, current, chosen)
  }
  // Signals carry no song data or write instructions. Reconcile from fresh reads when due.
  changed(demo: boolean, categories: Options['categories'], source?: Schedule) {
    let dirty = false
    for (const job of this.jobs)
      if (job !== source && job.demo === demo && watchScope(job).some((c) => categories.includes(c)))
        if (enqueue(job, this.now(), 'change')) dirty = true
    if (dirty) this.save()
  }
  async sampleLike(name: string) {
    this.assertIdle()
    const s = this.job(name)
    if (!s.demo || !s.enabled || !s.watch || !watchScope(s).includes('favorites'))
      throw Error('Enable a demo watch for favorites first.')
    this.busy = 'Adding a sample like'
    try {
      const demo = this.providers(true).spotify
      const signal = AbortSignal.timeout(5000)
      const lib = await demo.read(['favorites'], () => {}, signal)
      const candidates = await demo.search({ id: '', kind: 'song', name: '', artist: '' }, signal)
      const item = candidates.find((m) => !m.unavailable && !lib.favorites.some((x) => x.id === m.id))
      if (!item) throw Error('All sample songs are already liked. Restart the demo worker to reset.')
      if (this.preview?.demo) this.preview = undefined
      if (this.ticket?.config.demo) this.ticket = undefined
      await demo.write({ category: 'favorites' }, [item], () => {})
      this.changed(true, ['favorites'])
      return { title: item.name }
    } finally {
      this.busy = ''
    }
  }
  private async observe(job: Schedule) {
    this.assertIdle()
    this.assertMode(job.demo)
    this.permissions(job.demo, job)
    this.busy = 'Checking for library changes'
    const ctrl = new AbortController()
    try {
      const pair = this.providers(job.demo)
      if (pair.spotify.file) throw Error('Imported music cannot be watched.')
      const scope = watchScope(job)
      const [apple, spotify] = await Promise.all([
        pair.apple.read(scope, this.report, ctrl.signal),
        pair.spotify.read(scope, this.report, ctrl.signal),
      ])
      const digest = signature(job, { apple, spotify })
      const previous = this.baselines.get(job)
      if (previous && previous !== digest) enqueue(job, this.now(), 'change')
      this.baselines.set(job, digest)
      job.checked = this.now()
    } catch (error) {
      const waiting = transient(error) && retry(job, this.now())
      if (!waiting) stopJob(job)
      this.record({
        job: job.name || 'Main',
        when: this.now(),
        demo: job.demo,
        mode: job.mode,
        trigger: 'change',
        count: 0,
        pending: 0,
        warnings: 1,
        direction: job.direction,
        error: waiting
          ? 'Library check interrupted. A fresh comparison is queued.'
          : 'Library check failed. Check access and re-enable the schedule.',
      })
    } finally {
      ctrl.abort()
      this.busy = ''
      this.save()
    }
  }
  async tick() {
    const now = this.now(),
      first = this.lastTick === undefined,
      woke = !first && now - this.lastTick! > 90000
    this.lastTick = now
    for (const job of this.jobs)
      if (job.enabled && ((first && job.startup) || (woke && job.wake))) job.next = now
    const ready = this.jobs.filter((j) => j.enabled && !quiet(j, now))
    const next = (j: Schedule) => j.queued?.at ?? j.next ?? Infinity
    const s = ready.filter((j) => next(j) <= now).sort((a, b) => next(a) - next(b))[0]
    const expiry = this.state.credentials.apple?.expires
    if (
      expiry &&
      expiry - now < 7 * 86400000 &&
      this.reminded !== expiry &&
      this.jobs.some((j) => j.notify && j.enabled && !j.demo && !quiet(j, now))
    ) {
      this.reminded = expiry
      notify('Apple authorization expires soon. Reconnect in Accounts.')
    }
    if (this.preview && this.preview.until <= this.now()) this.preview = undefined
    if (!this.busy && this.ticket && this.ticket.until <= now) this.ticket = undefined
    if (!this.busy && this.state.credentials.spotify?.method === 'standard') {
      const cutoff = now - 1800000
      this.state.snapshots = this.state.snapshots?.filter((x) => x.demo || x.when > cutoff)
      for (const h of this.state.history)
        if (!h.demo && h.when <= cutoff) {
          delete h.details
          delete h.undo
        }
      for (const q of this.state.inbox || []) if (!q.schedule.demo && q.when <= cutoff) q.items = []
      if (!this.state.snapshots?.some((x) => !x.demo)) {
        if (this.state.journals) delete this.state.journals.false
        if (this.state.memory) delete this.state.memory.false
        if (this.state.missing) delete this.state.missing.false
      }
    }
    if (this.busy) return
    if (s) return this.run(s.queued?.attempt ? 'retry' : s.queued ? 'change' : 'timer', s.name)
    const watch = ready.find(
      (j) => j.watch && !j.queued && (j.checked === undefined || now - j.checked >= checkInterval),
    )
    if (watch) await this.observe(watch)
  }
  async run(trigger: Exclude<Run['trigger'], 'manual'> = 'now', name = 'Main') {
    this.assertIdle()
    const s = this.job(name)
    if (!s.enabled) throw Error('Enable a schedule first.')
    this.assertMode(s.demo)
    this.permissions(s.demo, s)
    if (trigger === 'now' || s.next === null || s.next <= this.now()) s.next = due(s, this.now())
    if (s.watch) enqueue(s, this.now(), 'timer')
    this.save()
    const entry = await this.perform(trigger, s, s.demo)
    if (s.notify && !quiet(s, this.now()))
      notify(entry.error ? 'Sync needs attention' : entry.count + ' added · ' + entry.pending + ' to review')
    return entry
  }
  private async perform(
    trigger: Run['trigger'],
    options: Options,
    demo: boolean,
    approved?: Preview,
    chosen?: Selection,
  ) {
    const mode = trigger === 'manual' ? 'approved' : (options as Schedule).mode
    const entry: Run = {
      trigger,
      job: trigger === 'manual' ? undefined : (options as Schedule).name || 'Main',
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
          (libs) => {
            this.snapshot(demo, options.categories, libs)
            const job = options as Schedule
            if (entry.job && job.watch) {
              this.baselines.set(job, signature(options, libs))
              job.checked = this.now()
            }
          },
        ))
      if (!approved) this.track(demo, plan)
      entry.warnings = plan.warnings.length
      const selected =
        chosen || (mode === 'exact' && !pair.spotify.file ? exactOnly(plan) : new Map<string, number>())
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
      entry.details = plan.changes.map(
        (c) =>
          (selected.has(c.key)
            ? 'Selected'
            : c.status === 'manual'
              ? 'Manual in Spotify'
              : c.status === 'skipped'
                ? 'Unavailable'
                : 'Pending') +
          ' · ' +
          c.source.name +
          ' · ' +
          c.source.artist +
          ' → ' +
          c.to +
          ' / ' +
          (c.target.listName || categories[c.target.category]),
      )
      entry.pending = plan.changes.length
      if (selected.size) {
        this.ticket = undefined
        // Consume outstanding plans before the first write, also across crashes.
        this.preview = undefined
        this.state.writing = entry
        this.save()
        await apply(pair, plan, selected, this.report, (count) => {
          entry.count = count
          this.save()
        })
        for (const msg of pair.spotify.notices || []) {
          entry.details.push(msg)
          entry.warnings++
        }
        entry.undo = plan.changes.flatMap((c) => {
          const pick = selected.get(c.key)
          const category = c.target.category
          return pick !== undefined &&
            c.to === 'spotify' &&
            !c.target.listName &&
            (category === 'favorites' || category === 'albums')
            ? [{ category, id: c.candidates[pick].id }]
            : []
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
      if (
        entry.count &&
        entry.confirmed !== undefined &&
        entry.confirmed < entry.count &&
        this.jobs.some((s) => s.enabled && s.watch && s.demo === demo)
      ) {
        for (const job of this.jobs) if (job.demo === demo && job.watch) stopJob(job)
        entry.error =
          'Could not verify every addition. Watching paused. Check both libraries before resuming.'
      } else if (entry.count) {
        this.changed(
          demo,
          [...new Set(plan.changes.filter((c) => selected.has(c.key)).map((c) => c.target.category))],
          entry.job ? (options as Schedule) : undefined,
        )
      }
      if (entry.job) delete (options as Schedule).queued
      entry.pending = Math.max(0, entry.pending - entry.count)
      if (entry.job) {
        const queue = (this.state.inbox || []).filter((x) => (x.schedule.name || 'Main') !== entry.job)
        if (entry.pending)
          queue.unshift({
            schedule: structuredClone(options as Schedule),
            when: entry.when,
            total: entry.pending,
            items: plan.changes
              .filter((c) => !selected.has(c.key))
              .slice(0, 200)
              .map((c) => c.source.name + ' · ' + c.source.artist + ' → ' + c.to),
          })
        this.state.inbox = queue
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : ''
      entry.error =
        /^(Spotify|Apple Music|Apple developer|Apple did not|Unexpected music|Incomplete library|Could not determine|Could not verify)/.test(
          message,
        )
          ? message.slice(0, 200)
          : 'Sync interrupted. Check your network and accounts, then scan again.'
      if (this.state.writing || /expired|denied access|authorization failed/.test(entry.error)) this.pause()
      else if (entry.job && (options as Schedule).watch) {
        const job = options as Schedule
        if (transient(err) && retry(job, this.now()))
          entry.error = 'Connection interrupted. A fresh comparison is queued.'
        else {
          stopJob(job)
          entry.error += ' Schedule paused. Check access before resuming.'
        }
      }
    } finally {
      ctrl.abort()
      delete this.state.writing
      this.busy = ''
      this.record(entry)
    }
    return entry
  }
}
