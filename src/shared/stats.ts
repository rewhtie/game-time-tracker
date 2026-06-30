import type { GameSession, StatsOptions, StatsPoint } from './types.js'

export function buildStats(sessions: GameSession[], options: StatsOptions): StatsPoint[] {
  const totals = new Map<string, { sortKey: string; totalSeconds: number; label: string }>()

  for (const session of sessions) {
    if (session.status === 'running') {
      continue
    }

    if (options.gameId && session.gameId !== options.gameId) {
      continue
    }

    const durationSeconds = session.durationSeconds ?? 0
    if (durationSeconds <= 0) {
      continue
    }

    const startedAt = new Date(session.startedAt)
    const { sortKey, label } = bucketFor(startedAt, options.range)
    const existing = totals.get(sortKey)
    if (existing) {
      existing.totalSeconds += durationSeconds
    } else {
      totals.set(sortKey, { sortKey, label, totalSeconds: durationSeconds })
    }
  }

  return Array.from(totals.values())
    .sort((left, right) => left.sortKey.localeCompare(right.sortKey))
    .map(({ label, totalSeconds }) => ({ label, totalSeconds }))
}

/**
 * Sort key drives chronological ordering on the chart x-axis; label is what
 * the user reads. Keeping them separate lets the label be friendly (e.g.
 * "06-22 ~ 06-28") while sorting stays unambiguous (e.g. "2026-W26").
 */
function bucketFor(date: Date, range: StatsOptions['range']): { sortKey: string; label: string } {
  if (range === 'day') {
    const sortKey = formatDateKey(date)
    return { sortKey, label: `${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}` }
  }

  if (range === 'month') {
    const sortKey = `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`
    return { sortKey, label: `${date.getFullYear()}年${date.getMonth() + 1}月` }
  }

  return getWeekBucket(date)
}

function formatDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

/**
 * ISO week (Mon–Sun, week 1 contains Jan 4). Sort key is the ISO year+week,
 * label is the Monday and Sunday of that week formatted as MM-DD ~ MM-DD —
 * a "06-22 ~ 06-28" range is what a human actually wants to see on the axis.
 */
function getWeekBucket(date: Date): { sortKey: string; label: string } {
  const copy = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
  const day = copy.getUTCDay() || 7
  // Shift to that ISO week's Thursday to compute the (possibly different) ISO year.
  copy.setUTCDate(copy.getUTCDate() + 4 - day)
  const isoYear = copy.getUTCFullYear()
  const yearStart = new Date(Date.UTC(isoYear, 0, 1))
  const week = Math.ceil(((copy.getTime() - yearStart.getTime()) / 86400000 + 1) / 7)

  // Walk back to the Monday of this ISO week to get the actual date range.
  const monday = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
  const mondayShift = (monday.getUTCDay() || 7) - 1
  monday.setUTCDate(monday.getUTCDate() - mondayShift)
  const sunday = new Date(monday.getTime() + 6 * 86400000)

  const sortKey = `${isoYear}-W${pad2(week)}`
  const label = `${pad2(monday.getUTCMonth() + 1)}-${pad2(monday.getUTCDate())} ~ ${pad2(sunday.getUTCMonth() + 1)}-${pad2(sunday.getUTCDate())}`
  return { sortKey, label }
}
