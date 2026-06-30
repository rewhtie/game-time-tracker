import { describe, expect, it } from 'vitest'
import { formatDuration, formatDateTime } from './time'

describe('formatDuration', () => {
  it('formats zero seconds as 0 minutes', () => {
    expect(formatDuration(0)).toBe('0分钟')
  })

  it('formats seconds below one hour as minutes', () => {
    expect(formatDuration(59)).toBe('1分钟')
    expect(formatDuration(600)).toBe('10分钟')
  })

  it('formats hours and minutes', () => {
    expect(formatDuration(5400)).toBe('1小时30分钟')
  })
})

describe('formatDateTime', () => {
  it('formats missing values as dash', () => {
    expect(formatDateTime(undefined)).toBe('-')
  })

  it('formats ISO strings with local date and time parts', () => {
    const result = formatDateTime('2026-06-22T12:30:00.000Z')
    expect(result).toMatch(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}/)
  })
})
