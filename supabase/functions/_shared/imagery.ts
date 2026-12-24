export type Verdict = 'ok' | 'gone' | 'unknown'

/** Asks Mapillary whether a photo still exists. Anything unclear is "unknown", never "gone". */
export async function checkImage(id: string): Promise<Verdict> {
  if (id.startsWith('fixture-')) return id.includes('gone') ? 'gone' : 'ok' // local test panoramas
  const token = Deno.env.get('MAPILLARY_TOKEN')
  if (!token) {
    console.warn('MAPILLARY_TOKEN is not set, so broken photos cannot be confirmed')
    return 'unknown'
  }
  try {
    const res = await fetch(`https://graph.mapillary.com/${encodeURIComponent(id)}?fields=id,thumb_1024_url`, {
      headers: { Authorization: `OAuth ${token}` }, signal: AbortSignal.timeout(6000),
    })
    const body = await res.json()
    // Code 100 with subcode 33 is "object does not exist". Token and rate limit errors use other codes.
    if (!res.ok) return body?.error?.code === 100 && body.error.error_subcode === 33 ? 'gone' : 'unknown'
    if (!body.thumb_1024_url) return 'gone'
    const thumb = await fetch(body.thumb_1024_url, { method: 'HEAD', signal: AbortSignal.timeout(6000) })
    return thumb.ok ? 'ok' : thumb.status === 404 || thumb.status === 410 ? 'gone' : 'unknown'
  } catch {
    return 'unknown'
  }
}
