import { expect, test } from 'vitest'
import { distance, shareText } from '../src/lib/format.ts'

test('the shared text has scores and nothing that spoils a location', () => {
  const card = (position: number, score: number, clues: number) => ({
    position, score, clues, distanceKm: 1234, country: 'Peru', continent: 'South America', imageId: 'secret-id', capturedAt: null,
    guess: { lat: 1, lng: 2 }, answer: { lat: 3, lng: 4 },
  })
  const text = shareText('Postmarked', { mode: 'daily', day: '2026-12-24', total: 1600, results: [card(1, 1000, 0), card(2, 600, 2), card(3, 0, 1)] }, 'https://example.com/')
  expect(text).toBe([
    'Postmarked, Daily Post, 24 Dec 2026', '✉️ ■■■■■■■■■■ 1000', '✉️ ■■■■■■□□□□ 600 (2 clues)', '✉️ □□□□□□□□□□ 0 (1 clue)', '1,600 of 5,000', 'https://example.com/',
  ].join('\n'))
})

test.each([[0.0421, '42 m'], [0.9996, '1000 m'], [1, '1.0 km'], [99.94, '99.9 km'], [12345.6, '12,346 km']])('%d km reads as %s', (km, text) => {
  expect(distance(km)).toBe(text)
})
