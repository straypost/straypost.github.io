import type { Box } from './geo.ts'

export interface Photo { id: string; lat: number; lng: number; capturedAt: number | null; quality: number | null }
export class FatalError extends Error {}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
interface Options { token: string; perSecond: number; endpoint?: string; pauseMs?: number }

/** Searches small boxes for 360 degree photos, one paced queue for all callers. */
export function mapillary({ token, perSecond, endpoint = 'https://graph.mapillary.com', pauseMs = 60_000 }: Options) {
  let slot = 0
  let requests = 0
  const paced = async () => {
    const now = Date.now()
    slot = Math.max(now, slot + 1000 / perSecond)
    await sleep(slot - now)
    requests++
  }

  async function search(box: Pick<Box, 'at' | 'size'>, depth = 0): Promise<Photo[]> {
    const half = box.size / 2
    const lngHalf = Math.min(0.049, half / Math.max(0.2, Math.cos((box.at.lat * Math.PI) / 180)))
    const bbox = [box.at.lng - lngHalf, box.at.lat - half, box.at.lng + lngHalf, box.at.lat + half].map((n) => n.toFixed(6)).join()
    const query = new URLSearchParams({
      bbox, is_pano: 'true', min_megapixels: '8', limit: '40', fields: 'id,is_pano,computed_geometry,captured_at,quality_score',
    })
    for (let attempt = 0; ; attempt++) {
      await paced()
      let status = 0
      let body: any = null
      try {
        const res = await fetch(`${endpoint}/images?${query}`, { headers: { Authorization: `OAuth ${token}` }, signal: AbortSignal.timeout(45_000) })
        status = res.status
        body = await res.json()
      } catch { /* network trouble or not JSON: retried below */ }
      if (status === 200 && Array.isArray(body?.data)) {
        return body.data.filter((d: any) => d.is_pano && d.computed_geometry?.coordinates).map((d: any): Photo => ({
          id: String(d.id), lng: d.computed_geometry.coordinates[0], lat: d.computed_geometry.coordinates[1],
          capturedAt: d.captured_at ?? null, quality: d.quality_score ?? null,
        }))
      }
      const error = body?.error
      if (error?.code === 190 || status === 401) throw new FatalError(`Mapillary refused the token: ${error?.message ?? status}`)
      if (error?.code === 4 || status === 429) {
        console.log(`Rate limited. Waiting ${Math.round(pauseMs / 1000)} s.`)
        slot = Date.now() + pauseMs
        if (attempt >= 5) throw new FatalError('Still rate limited after several waits. Run the script again later, it continues where it stopped.')
        continue
      }
      if (error?.code === 100 && /Checked \d+ images/.test(error.message ?? '')) {
        // Too many ordinary photos in the box. Look closer to the middle, twice at most.
        return depth < 2 ? search({ at: box.at, size: box.size / 3 }, depth + 1) : []
      }
      if (attempt >= 3) throw new Error(`Search failed: ${error?.message ?? (status || 'no answer')}`)
      await sleep(Math.min(pauseMs, 1500 * 2 ** attempt))
    }
  }
  return { search, get requests() { return requests } }
}
