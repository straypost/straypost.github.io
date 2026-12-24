import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { distanceKm, type Point } from '../../supabase/functions/_shared/scoring.ts'

type Ring = [number, number][]
interface Area { code: string; country: string; continent: string; box: [number, number, number, number]; rings: Ring[] }
interface Feature<G, P> { geometry: G | null; properties: P }
export interface CountryFeature extends Feature<
  { type: 'Polygon'; coordinates: Ring[] } | { type: 'MultiPolygon'; coordinates: Ring[][] },
  { ADMIN: string; ADM0_A3: string; SUBUNIT: string; CONTINENT: string; REGION_UN: string }> {}

// Everyday English names, because the clue is the first letter.
const NAMES: Record<string, string> = {
  'Republic of Serbia': 'Serbia', 'United Republic of Tanzania': 'Tanzania', 'The Bahamas': 'Bahamas',
  'Federated States of Micronesia': 'Micronesia', 'Hong Kong S.A.R.': 'Hong Kong', 'Macao S.A.R': 'Macao',
  eSwatini: 'Eswatini', Aland: 'Åland', 'São Tomé and Principe': 'São Tomé and Príncipe', 'Saint Barthelemy': 'Saint Barthélemy',
}
// Bases, reefs and buffer zones that would make baffling answers.
const SKIP = /Sovereign Base|No Mans|Naval Base|Siachen|Bir Tawil|Reef|Bank|Spratly|Baykonur|Ice Field|Brazilian Island|Minor Outlying/

export function countryIndex(features: CountryFeature[]) {
  const areas: Area[] = []
  for (const { geometry, properties: p } of features) {
    if (!geometry || SKIP.test(p.ADMIN)) continue
    // Natural Earth shows who controls Crimea. This follows the UN position instead.
    const crimea = p.SUBUNIT === 'Crimea'
    const continent = p.CONTINENT.startsWith('Seven seas')
      ? p.REGION_UN === 'Americas' ? 'South America' : p.REGION_UN : p.CONTINENT
    for (const rings of geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates) {
      const box: Area['box'] = [Infinity, Infinity, -Infinity, -Infinity]
      for (const [x, y] of rings[0]!) {
        box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y)
      }
      areas.push({ code: crimea ? 'UKR' : p.ADM0_A3, country: crimea ? 'Ukraine' : NAMES[p.ADMIN] ?? p.ADMIN, continent, box, rings })
    }
  }
  return ({ lat, lng }: Point) => {
    for (const a of areas) {
      if (lng < a.box[0] || lng > a.box[2] || lat < a.box[1] || lat > a.box[3]) continue
      let inside = false
      for (const ring of a.rings) {
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
          const [xi, yi] = ring[i]!, [xj, yj] = ring[j]!
          if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside
        }
      }
      if (inside) return { code: a.code, country: a.country, continent: a.continent }
    }
    return null // at sea, or on a coast the outline cuts off
  }
}

/** Remembers points and answers "is anything within this distance?" */
export class Spacing {
  private cells = new Map<string, Point[]>()
  private km: number
  constructor(km: number) { this.km = km }
  private cell(p: Point) { return [Math.floor(p.lat / 0.1), Math.floor(p.lng / 0.1)] as const }
  add(p: Point) {
    const key = this.cell(p).join()
    this.cells.set(key, [...(this.cells.get(key) ?? []), p])
  }
  free(p: Point) {
    const [y, x] = this.cell(p)
    const reach = Math.min(1800, Math.ceil(this.km / (11.1 * Math.max(0.01, Math.cos((Math.min(89, Math.abs(p.lat) + 0.1) * Math.PI) / 180)))))
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -reach; dx <= reach; dx++) {
        const wrapped = ((((x + dx + 1800) % 3600) + 3600) % 3600) - 1800
        if (this.cells.get(`${y + dy},${wrapped}`)?.some((q) => distanceKm(p, q) < this.km)) return false
      }
    }
    return true
  }
}

export function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
export function shuffle<T>(items: T[], rnd: () => number): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}

export interface Box { id: string; code: string; kind: 'city' | 'town' | 'rural'; at: Point; size: number }
type Place = Feature<{ coordinates: [number, number] }, { adm0_a3: string; pop_max: number; name: string }>
type Road = Feature<{ type: 'LineString'; coordinates: Ring } | { type: 'MultiLineString'; coordinates: Ring[] }, unknown>

/** A shuffled list of small search boxes per country, mixing cities, towns and rural roads. */
export function planBoxes(places: Place[], roads: Road[], where: ReturnType<typeof countryIndex>, perCountry: number, seed: number) {
  const rnd = random(seed)
  const byCountry = new Map<string, Record<Box['kind'], Box[]>>()
  const add = (code: string, kind: Box['kind'], at: Point, size: number) => {
    const slot = byCountry.get(code) ?? { city: [], town: [], rural: [] }
    byCountry.set(code, slot)
    slot[kind].push({ id: `${kind}:${at.lat.toFixed(3)},${at.lng.toFixed(3)}`, code, kind, at, size })
  }
  const settled = new Spacing(12)
  for (const p of places) if (p.geometry) settled.add({ lng: p.geometry.coordinates[0], lat: p.geometry.coordinates[1] })
  for (const p of places) {
    if (!p.geometry) continue
    const [lng, lat] = p.geometry.coordinates
    const code = where({ lat, lng })?.code ?? p.properties.adm0_a3
    const city = p.properties.pop_max >= 300_000
    // Several boxes around a big city, one or two in a town.
    for (let i = 0; i < (city ? 6 : 2); i++) {
      const spread = i === 0 ? 0 : city ? 0.24 : 0.07
      add(code, city ? 'city' : 'town', { lat: lat + (rnd() - 0.5) * spread, lng: lng + (rnd() - 0.5) * spread }, 0.04)
    }
  }
  const lines = roads.flatMap((r) => !r.geometry ? [] : r.geometry.type === 'LineString' ? [r.geometry.coordinates] : r.geometry.coordinates)
  for (const line of lines) {
    const [lng, lat] = line[Math.floor(rnd() * line.length)]!
    if (!settled.free({ lat, lng })) continue
    const code = where({ lat, lng })?.code
    if (code) add(code, 'rural', { lat, lng }, 0.08)
  }
  const plan = new Map<string, Box[]>()
  for (const [code, kinds] of byCountry) {
    const [city, town, rural] = [shuffle(kinds.city, rnd), shuffle(kinds.town, rnd), shuffle(kinds.rural, rnd)]
    const mixed: Box[] = []
    while (mixed.length < perCountry && (city.length || town.length || rural.length)) {
      for (const list of [city, town, rural]) { const b = list.pop(); if (b) mixed.push(b) }
    }
    plan.set(code, mixed)
  }
  return plan
}

const NE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson'
/** Downloads a Natural Earth layer once. Everything after that works offline. */
export async function naturalEarth<T>(layer: string, dir: string): Promise<T[]> {
  const file = `${dir}/${layer}.geojson`
  if (!existsSync(file)) {
    console.log(`Downloading ${layer}`)
    mkdirSync(dir, { recursive: true })
    const res = await fetch(`${NE}/${layer}.geojson`)
    if (!res.ok) throw new Error(`Natural Earth answered ${res.status} for ${layer}`)
    writeFileSync(`${file}.part`, Buffer.from(await res.arrayBuffer()))
    renameSync(`${file}.part`, file)
  }
  return (JSON.parse(readFileSync(file, 'utf8')) as { features: T[] }).features
}
