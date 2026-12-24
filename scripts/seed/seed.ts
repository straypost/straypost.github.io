/**
 * Builds the location pool from Mapillary into .seed/locations.jsonl.
 * Stop it whenever you like: finished boxes are in the journal and are not searched again.
 *
 *   npm run seed -- --target 1500 --countries 50 --cap 40
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { countryIndex, naturalEarth, planBoxes, Spacing, type Box, type CountryFeature } from './geo.ts'
import { FatalError, mapillary, type Photo } from './mapillary.ts'

const { values: arg } = parseArgs({ options: {
  target: { type: 'string', default: '1500' },
  countries: { type: 'string', default: '50' },
  cap: { type: 'string', default: '40' },
  boxes: { type: 'string', default: '90' },
  rate: { type: 'string', default: '20' },
  dir: { type: 'string', default: '.seed' },
} })
const [target, wantCountries, cap, perCountry, rate] = [arg.target, arg.countries, arg.cap, arg.boxes, arg.rate].map(Number) as [number, number, number, number, number]
const PER_BOX = 2
const WORKERS = 30

export interface Location { image_id: string; lat: number; lng: number; country_code: string; country: string; continent: string; captured_at: string | null; kind: Box['kind'] }

const token = process.env.MAPILLARY_TOKEN
if (!token) {
  console.error('MAPILLARY_TOKEN is empty. Put your Mapillary client token in .env.seed (see README, "Seeding").')
  process.exit(1)
}
const dir = arg.dir
mkdirSync(dir, { recursive: true })
const poolFile = `${dir}/locations.jsonl`
const journalFile = `${dir}/journal.txt`
/** A run killed mid-write can leave half a line, which is dropped here. */
const lines = (file: string) => {
  if (!existsSync(file)) return []
  const text = readFileSync(file, 'utf8')
  if (text && !text.endsWith('\n')) writeFileSync(file, text.slice(0, text.lastIndexOf('\n') + 1))
  return text.slice(0, text.lastIndexOf('\n') + 1).split('\n').filter(Boolean)
}

const ne = `${process.env.SEED_NE_DIR ?? '.seed/natural-earth'}`
const [areas, places, roads] = await Promise.all([
  naturalEarth<CountryFeature>('ne_10m_admin_0_map_subunits', ne),
  naturalEarth<any>('ne_10m_populated_places_simple', ne),
  naturalEarth<any>('ne_10m_roads', ne),
])
const where = countryIndex(areas)
const plan = planBoxes(places, roads, where, perCountry, 20261224)

const pool = lines(poolFile).map((l) => JSON.parse(l) as Location)
const done = new Set(lines(journalFile))
const spacing = new Spacing(1)
const count = new Map<string, number>()
const ids = new Set<string>()
const remember = (l: Location) => {
  pool.push(l); ids.add(l.image_id); spacing.add(l)
  count.set(l.country_code, (count.get(l.country_code) ?? 0) + 1)
}
pool.splice(0).forEach(remember)
if (done.size) console.log(`Continuing: ${pool.length} locations from ${done.size} searched boxes`)

/** One box per country in turn, so no country can fill the pool early. */
function* queue(): Generator<Box> {
  const lists = [...plan.entries()].map(([code, boxes]) => ({ code, boxes: boxes.filter((b) => !done.has(b.id)) }))
  for (let round = 0; round < perCountry; round++) {
    for (const { code, boxes } of lists) {
      const box = boxes[round]
      if (box && (count.get(code) ?? 0) < cap) yield box
    }
  }
}
const enough = () => pool.length >= target && count.size >= wantCountries

const client = mapillary({ token, perSecond: rate, endpoint: process.env.MAPILLARY_ENDPOINT, pauseMs: process.env.MAPILLARY_ENDPOINT ? 200 : undefined })
let stop: string | null = null
let failed = 0
let searched = 0
process.on('SIGINT', () => { stop = 'Stopped by you' })

const better = (a: Photo, b: Photo) => (b.quality ?? 0.5) - (a.quality ?? 0.5)
function keep(box: Box, photos: Photo[]) {
  let taken = 0
  for (const p of photos.filter((x) => (x.quality ?? 1) >= 0.25).sort(better)) {
    if (taken >= PER_BOX) break
    const land = where(p)
    if (!land || ids.has(p.id) || (count.get(land.code) ?? 0) >= cap || !spacing.free(p)) continue
    const row: Location = {
      image_id: p.id, lat: p.lat, lng: p.lng, country_code: land.code, country: land.country, continent: land.continent,
      captured_at: p.capturedAt ? new Date(p.capturedAt).toISOString() : null, kind: box.kind,
    }
    remember(row)
    appendFileSync(poolFile, JSON.stringify(row) + '\n')
    taken++
  }
  // Written after the locations: a crash in between repeats the box rather than losing it.
  done.add(box.id)
  appendFileSync(journalFile, box.id + '\n')
}

const boxes = queue()
await Promise.all(Array.from({ length: WORKERS }, async () => {
  while (!stop && !enough()) {
    const next = boxes.next()
    if (next.done) break
    try {
      keep(next.value, await client.search(next.value))
    } catch (e) {
      if (e instanceof FatalError) { stop = e.message; break }
      failed++ // not in the journal, so the next run tries it again
      if (failed > 50 && failed > searched / 2) { stop = `Too many failed searches, last one: ${(e as Error).message}`; break }
    }
    if (++searched % 100 === 0) console.log(`${searched} boxes, ${pool.length} locations, ${count.size} countries`)
  }
}))

const by = (key: (l: Location) => string) => Object.fromEntries(
  [...Map.groupBy(pool, key)].map(([k, v]) => [k, v.length] as const).sort((a, b) => b[1] - a[1]))
const report = {
  locations: pool.length, countries: count.size, target, wantedCountries: wantCountries,
  reachedTarget: enough(), largestShare: `${((100 * Math.max(0, ...count.values())) / Math.max(1, pool.length)).toFixed(1)}%`,
  searchedBoxes: done.size, failedThisRun: failed, requestsThisRun: client.requests,
  byContinent: by((l) => l.continent), byKind: by((l) => l.kind), byCountry: by((l) => l.country),
}
writeFileSync(`${dir}/report.json`, JSON.stringify(report, null, 2) + '\n')
console.log(`\n${report.locations} locations in ${report.countries} countries. Largest country share ${report.largestShare}.`)
console.log(report.reachedTarget ? 'Target reached.' : stop ?? 'Every planned box was searched and the target was not reached. Raise --boxes to search more.')
console.log(`Details: ${dir}/report.json. Next: npm run seed:upload`)
if (stop) process.exitCode = 1
