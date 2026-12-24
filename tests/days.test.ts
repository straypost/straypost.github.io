import { expect, test } from 'vitest'
import { nextPostAt, streaks, utcDay } from '../supabase/functions/_shared/days.ts'

test('the day changes at 00:00 UTC, whatever the local time zone', () => {
  expect(utcDay(new Date('2026-12-31T23:59:59.999Z'))).toBe('2026-12-31')
  expect(utcDay(new Date('2027-01-01T00:00:00.000Z'))).toBe('2027-01-01')
  expect(utcDay(new Date('2026-06-01T01:30:00+02:00'))).toBe('2026-05-31')
  expect(nextPostAt(new Date('2026-12-31T23:59:59Z')).toISOString()).toBe('2027-01-01T00:00:00.000Z')
  expect(nextPostAt(new Date('2027-01-01T00:00:00Z')).toISOString()).toBe('2027-01-02T00:00:00.000Z')
})

test.each([
  ['nothing played', [], '2026-03-10', 0, 0],
  ['first day', ['2026-03-10'], '2026-03-10', 1, 1],
  ['yesterday still counts', ['2026-03-08', '2026-03-09'], '2026-03-10', 2, 2],
  ['a missed day ends it', ['2026-03-07', '2026-03-08'], '2026-03-10', 0, 2],
  ['restart after a gap', ['2026-03-01', '2026-03-02', '2026-03-03', '2026-03-09', '2026-03-10'], '2026-03-10', 2, 3],
  ['across a month and a leap day', ['2028-02-28', '2028-02-29', '2028-03-01'], '2028-03-01', 3, 3],
  ['across new year', ['2026-12-31', '2027-01-01'], '2027-01-01', 2, 2],
  ['across a clock change', ['2026-03-28', '2026-03-29', '2026-03-30'], '2026-03-30', 3, 3],
  ['unordered with duplicates', ['2026-03-10', '2026-03-09', '2026-03-10'], '2026-03-10', 2, 2],
])('streak: %s', (_name, days, today, current, best) => {
  expect(streaks(days, today)).toEqual({ current, best })
})
