import { expect, test } from 'vitest'
import { distanceKm, scoreGuess } from '../supabase/functions/_shared/scoring.ts'
import expected from './expected.json'

const point = ([lat, lng]: number[]) => ({ lat: lat!, lng: lng! })

test.each(expected.distances)('distance $a to $b', ({ a, b, km }) => {
  expect(distanceKm(point(a), point(b))).toBeCloseTo(km, 6)
  expect(distanceKm(point(b), point(a))).toBeCloseTo(km, 6)
})

test.each(expected.scores)('scores at $km km with 0, 1 and 2 clues', ({ km, scores }) => {
  expect([0, 1, 2].map((clues) => scoreGuess(km, clues))).toEqual(scores)
})

test('within 100 m is a full score, and clues still cost', () => {
  expect(scoreGuess(0.0999, 0)).toBe(1000)
  expect(scoreGuess(0.0999, 2)).toBe(600)
})
