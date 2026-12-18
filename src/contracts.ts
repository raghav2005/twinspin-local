import { defaultOptions, type Options } from './sync'
export const intervals = [1, 3, 6, 12, 24, 168] as const
export type Schedule = Options & {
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
  confirmed?: number
  when: number
  demo: boolean
  direction: Options['direction']
  count: number
  pending: number
  warnings: number
  trigger: 'manual' | 'timer' | 'now'
  mode: 'review' | 'exact' | 'approved'
  error?: string
}
export type Status = {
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
