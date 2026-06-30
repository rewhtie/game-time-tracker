import { describe, expect, it } from 'vitest'
import { buildStats } from './stats'
import type { GameSession } from './types'

const sessions: GameSession[] = [
  {
    id: 's1',
    gameId: 'g1',
    startedAt: '2026-06-01T10:00:00.000Z',
    endedAt: '2026-06-01T11:00:00.000Z',
    durationSeconds: 3600,
    status: 'finished',
  },
  {
    id: 's2',
    gameId: 'g1',
    startedAt: '2026-06-02T10:00:00.000Z',
    endedAt: '2026-06-02T10:30:00.000Z',
    durationSeconds: 1800,
    status: 'interrupted',
  },
  {
    id: 's3',
    gameId: 'g2',
    startedAt: '2026-06-02T10:00:00.000Z',
    durationSeconds: 9999,
    status: 'running',
  },
]

describe('buildStats', () => {
  it('groups finished and interrupted sessions by day', () => {
    expect(buildStats(sessions, { range: 'day' })).toEqual([
      { label: '06-01', totalSeconds: 3600 },
      { label: '06-02', totalSeconds: 1800 },
    ])
  })

  it('filters by game ID', () => {
    expect(buildStats(sessions, { range: 'day', gameId: 'g2' })).toEqual([])
  })

  it('groups by month', () => {
    expect(buildStats(sessions, { range: 'month' })).toEqual([
      { label: '2026年6月', totalSeconds: 5400 },
    ])
  })

  it('groups by natural week label as a Mon~Sun date range', () => {
    expect(buildStats(sessions, { range: 'week' })).toEqual([
      { label: '06-01 ~ 06-07', totalSeconds: 5400 },
    ])
  })

  // Edge cases — the week algorithm has to deal with weeks straddling month
  // and year boundaries, and ISO weeks don't always agree with the calendar
  // year (a Monday in late December can belong to next year's week 1).

  it('labels a week that straddles two months with the actual MM-DD range', () => {
    // 2026-08-31 is Monday, 2026-09-06 is Sunday — same ISO week, two months.
    const crossMonth: GameSession[] = [
      session('2026-08-31T12:00:00.000Z', 1000),
      session('2026-09-02T12:00:00.000Z', 2000),
      session('2026-09-06T12:00:00.000Z', 3000),
    ]
    expect(buildStats(crossMonth, { range: 'week' })).toEqual([
      { label: '08-31 ~ 09-06', totalSeconds: 6000 },
    ])
  })

  it('labels a week that straddles a year boundary correctly', () => {
    // 2025-12-29 (Mon) through 2026-01-04 (Sun) is ISO 2026-W01 — same bucket.
    const crossYear: GameSession[] = [
      session('2025-12-30T12:00:00.000Z', 1000),
      session('2026-01-02T12:00:00.000Z', 2000),
    ]
    expect(buildStats(crossYear, { range: 'week' })).toEqual([
      { label: '12-29 ~ 01-04', totalSeconds: 3000 },
    ])
  })

  it('orders week buckets chronologically across a year boundary', () => {
    // The W52/W01 buckets must sort by ISO year+week, not by the visible MM-DD.
    const acrossWeeks: GameSession[] = [
      session('2025-12-20T12:00:00.000Z', 1000), // 2025-W51
      session('2025-12-30T12:00:00.000Z', 2000), // 2026-W01
      session('2026-01-10T12:00:00.000Z', 3000), // 2026-W02
    ]
    expect(buildStats(acrossWeeks, { range: 'week' })).toEqual([
      { label: '12-15 ~ 12-21', totalSeconds: 1000 },
      { label: '12-29 ~ 01-04', totalSeconds: 2000 },
      { label: '01-05 ~ 01-11', totalSeconds: 3000 },
    ])
  })

  it('keeps months and years separate when grouping by month', () => {
    const acrossMonths: GameSession[] = [
      session('2025-12-15T12:00:00.000Z', 1000),
      session('2026-01-05T12:00:00.000Z', 2000),
      session('2026-02-09T12:00:00.000Z', 3000),
    ]
    expect(buildStats(acrossMonths, { range: 'month' })).toEqual([
      { label: '2025年12月', totalSeconds: 1000 },
      { label: '2026年1月', totalSeconds: 2000 },
      { label: '2026年2月', totalSeconds: 3000 },
    ])
  })
})

function session(startedAt: string, durationSeconds: number): GameSession {
  return {
    id: startedAt,
    gameId: 'g1',
    startedAt,
    endedAt: startedAt,
    durationSeconds,
    status: 'finished',
  }
}
