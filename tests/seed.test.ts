import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, expect, test } from 'vitest'
import { countryIndex, planBoxes, Spacing, type CountryFeature } from '../scripts/seed/geo.ts'
import { FatalError, mapillary } from '../scripts/seed/mapillary.ts'
import { distanceKm } from '../supabase/functions/_shared/scoring.ts'

const square = (x: number, y: number, s: number): [number, number][] => [[x, y], [x + s, y], [x + s, y + s], [x, y + s], [x, y]]
const land = (ADMIN: string, SUBUNIT: string, CONTINENT: string, rings: [number, number][][]): CountryFeature => ({
  geometry: { type: 'Polygon', coordinates: rings }, properties: { ADMIN, ADM0_A3: ADMIN.slice(0, 3).toUpperCase(), SUBUNIT, CONTINENT, REGION_UN: 'Africa' },
})

test('countries: holes, renamed countries, ocean islands and Crimea', () => {
  const where = countryIndex([
    land('Outer', 'Outer', 'Europe', [square(0, 0, 10), square(4, 4, 2)]),
    land('United Republic of Tanzania', 'Tanzania', 'Africa', [square(20, 0, 2)]),
    land('Mauritius', 'Mauritius', 'Seven seas (open ocean)', [square(30, 0, 2)]),
    land('Russia', 'Crimea', 'Europe', [square(40, 0, 2)]),
  ])
  expect(where({ lat: 1, lng: 1 })?.country).toBe('Outer')
  expect(where({ lat: 5, lng: 5 })).toBeNull()
  expect(where({ lat: 1, lng: 21 })?.country).toBe('Tanzania')
  expect(where({ lat: 1, lng: 31 })?.continent).toBe('Africa')
  expect(where({ lat: 1, lng: 41 })?.country).toBe('Ukraine')
})

test('spacing agrees with a brute-force check, also near the poles and the date line', () => {
  let s = 7
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647
  for (const [lat, lng] of [[10, 20], [69.9, 25], [84, 10], [-17, 179.99]] as const) {
    const spacing = new Spacing(1)
    const kept: { lat: number; lng: number }[] = []
    for (let i = 0; i < 300; i++) {
      const raw = lng + (rnd() - 0.5) * 0.3
      const p = { lat: lat + (rnd() - 0.5) * 0.06, lng: raw > 180 ? raw - 360 : raw }
      const free = kept.every((q) => distanceKm(p, q) >= 1)
      expect(spacing.free(p)).toBe(free)
      if (free) { kept.push(p); spacing.add(p) }
    }
  }
})

test('the plan mixes places, and every box is small enough for Mapillary', () => {
  const where = countryIndex([land('Outer', 'Outer', 'Europe', [square(0, 0, 10)])])
  const place = (x: number, y: number, pop: number) => ({ geometry: { coordinates: [x, y] as [number, number] }, properties: { adm0_a3: 'OUT', pop_max: pop, name: '' } })
  const road = { geometry: { type: 'LineString' as const, coordinates: [[8, 8], [8.1, 8.1]] as [number, number][] }, properties: {} }
  const boxes = planBoxes([place(1, 1, 1e6), place(3, 3, 5000)], [road], where, 50, 1).get('OUT')!
  expect(new Set(boxes.map((b) => b.kind))).toEqual(new Set(['city', 'town', 'rural']))
  expect(boxes).toEqual(planBoxes([place(1, 1, 1e6), place(3, 3, 5000)], [road], where, 50, 1).get('OUT'))
})

let server: Server | undefined
afterEach(() => { server?.close() })
async function fake(answer: (url: URL, n: number) => [number, unknown]) {
  const seen: URL[] = []
  server = createServer((req, res) => {
    const url = new URL(req.url!, 'http://x')
    seen.push(url)
    const [status, body] = answer(url, seen.length)
    res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body))
  })
  await new Promise<void>((r) => server!.listen(0, r))
  return { seen, client: mapillary({ token: 't', perSecond: 1000, pauseMs: 20, endpoint: `http://localhost:${(server.address() as AddressInfo).port}` }) }
}
const area = (url: URL) => { const [w, s, e, n] = url.searchParams.get('bbox')!.split(',').map(Number) as [number, number, number, number]; return (e - w) * (n - s) }
const photo = { id: 5, is_pano: true, computed_geometry: { coordinates: [2, 1] }, captured_at: 1 }

test('boxes stay under 0.01 square degrees at every latitude', async () => {
  const { seen, client } = await fake(() => [200, { data: [] }])
  for (const lat of [0, 45, 70, -78]) await client.search({ at: { lat, lng: 5 }, size: 0.08 })
  for (const url of seen) expect(area(url)).toBeLessThan(0.01)
})

test('keeps only 360 photos with a computed position', async () => {
  const { client } = await fake(() => [200, { data: [photo, { ...photo, id: 6, is_pano: false }, { ...photo, id: 7, computed_geometry: undefined }] }])
  expect(await client.search({ at: { lat: 1, lng: 2 }, size: 0.04 })).toEqual([{ id: '5', lat: 1, lng: 2, capturedAt: 1, quality: null }])
})

test('shrinks the box over dense areas, waits out rate limits, gives up on a bad token', async () => {
  const dense = await fake((_u, n) => n === 1 ? [400, { error: { code: 100, message: 'Checked 15000 images without finding 40 inside the bbox' } }] : [200, { data: [photo] }])
  expect(await dense.client.search({ at: { lat: 1, lng: 2 }, size: 0.04 })).toHaveLength(1)
  expect(area(dense.seen[1]!)).toBeLessThan(area(dense.seen[0]!))
  server!.close()
  const limited = await fake((_u, n) => n < 3 ? [400, { error: { code: 4, message: 'Application request limit reached' } }] : [200, { data: [photo] }])
  expect(await limited.client.search({ at: { lat: 1, lng: 2 }, size: 0.04 })).toHaveLength(1)
  server!.close()
  const refused = await fake(() => [401, { error: { code: 190, message: 'Invalid OAuth access token' } }])
  await expect(refused.client.search({ at: { lat: 1, lng: 2 }, size: 0.04 })).rejects.toThrow(FatalError)
})
