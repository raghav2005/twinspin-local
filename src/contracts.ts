import { defaultOptions, type Options } from './sync'
export const intervals = [1, 3, 6, 12, 24, 168] as const
export type PendingCheck = {
  since: number
  at: number
  attempt: number
  reason: 'change' | 'restart' | 'retry' | 'timer'
}
export type Schedule = Options & {
  watch?: boolean
  checked?: number
  queued?: PendingCheck
  name?: string
  time?: string
  weekdays?: number[]
  startup?: boolean
  wake?: boolean
  notify?: boolean
  quietFrom?: string
  quietTo?: string
  enabled: boolean
  demo: boolean
  hours: number
  mode: 'review' | 'exact'
  next: number | null
}
export const initialSchedule: Schedule = {
  ...defaultOptions,
  enabled: false,
  demo: true,
  hours: 24,
  mode: 'review',
  next: null,
}
export type Run = {
  undo?: { category: 'favorites' | 'albums'; id: string }[]
  removed?: number
  details?: string[]
  job?: string
  confirmed?: number
  when: number
  demo: boolean
  direction: Options['direction']
  count: number
  pending: number
  warnings: number
  trigger: 'manual' | 'timer' | 'now' | 'change' | 'retry'
  mode: 'review' | 'exact' | 'approved'
  error?: string
}
export type Inbox = { schedule: Schedule; when: number; items: string[]; total: number }
export type Status = {
  spotifyImport?: ReturnType<typeof import('./free').importSummary>
  spotifyFree?: boolean
  spotifyAccess?: import('./spotifyAccess').SpotifyAccess
  mac?: boolean
  progress?: number
  jobs: Schedule[]
  inbox: Inbox[]
  shortcut: boolean
  profiles: import('./rules').Profile[]
  connected: { apple: boolean; spotify: boolean }
  schedule: Schedule
  history: Run[]
  busy: string
  origin: string
  mobile: boolean
  expires: number | null
  version: string
}
