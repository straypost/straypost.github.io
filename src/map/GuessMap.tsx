import 'maplibre-gl/dist/maplibre-gl.css'
import { LngLat, LngLatBounds, Map as MapLibre, Marker, setWorkerUrl, type GeoJSONSource } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { useEffect, useRef, useState } from 'react'
import type { Point } from '../../supabase/functions/_shared/scoring.ts'
import { pinSvg } from '../art/Stamp.tsx'

setWorkerUrl(workerUrl)
const STYLE = 'https://tiles.openfreemap.org/styles/positron'

interface Props {
  stamp: Point | null
  onStamp: (at: Point) => void
  /** Set after the guess: shows both points and the line between them. */
  answer: Point | null
  /** Changes when a new round begins, which resets the view. */
  round: number
  onReady: (ready: boolean) => void
}

const element = (kind: 'guess' | 'answer') => {
  const el = document.createElement('div')
  el.className = `pin pin-${kind}`
  el.innerHTML = pinSvg(kind)
  return el
}

/** Points along the great circle, unwrapped so the line can cross the date line. */
function arc(a: Point, b: Point): [number, number][] {
  const rad = Math.PI / 180
  const v = (p: Point) => [Math.cos(p.lat * rad) * Math.cos(p.lng * rad), Math.cos(p.lat * rad) * Math.sin(p.lng * rad), Math.sin(p.lat * rad)] as const
  const [p, q] = [v(a), v(b)]
  const angle = Math.acos(Math.max(-1, Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2])))
  if (angle < 1e-6 || Math.PI - angle < 1e-6) return [[a.lng, a.lat], [b.lng, b.lat]]
  const out: [number, number][] = []
  for (let i = 0; i <= 96; i++) {
    const [s, t] = [Math.sin((1 - i / 96) * angle) / Math.sin(angle), Math.sin((i / 96) * angle) / Math.sin(angle)]
    const [x, y, z] = [s * p[0] + t * q[0], s * p[1] + t * q[1], s * p[2] + t * q[2]]
    let lng = Math.atan2(y, x) / rad
    const before = out.at(-1)?.[0] ?? a.lng
    lng += Math.round((before - lng) / 360) * 360
    out.push([lng, Math.atan2(z, Math.hypot(x, y)) / rad])
  }
  return out
}

export default function GuessMap({ stamp, onStamp, answer, round, onReady }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<MapLibre | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [attempt, setAttempt] = useState(0)
  const live = useRef({ onStamp, locked: false })
  live.current = { onStamp, locked: !!answer }

  useEffect(() => {
    const m = new MapLibre({
      container: box.current!, style: STYLE, center: [10, 20], zoom: 0.4, minZoom: 0, maxZoom: 17,
      dragRotate: false, pitchWithRotate: false, touchPitch: false, maxPitch: 0, attributionControl: { compact: false },
    })
    map.current = m
    m.touchZoomRotate.disableRotation()
    m.keyboard.disableRotation()
    setState('loading')
    m.on('error', () => { if (!m.isStyleLoaded() && !m.getLayer('background')) setState('failed') })
    m.on('load', () => {
      const paint = (id: string, key: 'background-color' | 'fill-color' | 'line-color' | 'text-color', value: string) => { if (m.getLayer(id)) m.setPaintProperty(id, key, value) }
      paint('background', 'background-color', '#f6f4ec')
      paint('water', 'fill-color', '#b3ccd8')
      paint('park', 'fill-color', '#e2e8d8')
      paint('landcover_wood', 'fill-color', '#dfe6d5')
      paint('landuse_residential', 'fill-color', '#ece8dc')
      for (const id of ['boundary_2', 'boundary_disputed']) paint(id, 'line-color', '#7c8798')
      for (const layer of m.getStyle().layers) {
        if (layer.type === 'symbol' && layer.id.startsWith('label_')) paint(layer.id, 'text-color', '#14233a')
      }
      m.addSource('flight', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
      m.addLayer({ id: 'flight', type: 'line', source: 'flight', paint: { 'line-color': '#c62f2d', 'line-width': 3, 'line-dasharray': [2, 1.4] } })
      setState('ready')
    })
    m.on('click', (e) => {
      if (live.current.locked) return
      const at = e.lngLat.wrap()
      live.current.onStamp({ lat: at.lat, lng: at.lng })
    })
    return () => { map.current = null; m.remove() }
  }, [attempt])

  useEffect(() => onReady(state === 'ready'), [state])

  // The guess stamp
  useEffect(() => {
    const m = map.current
    if (!m || !stamp) return
    // Keep the stamp on the world copy the player is looking at.
    const lng = stamp.lng + Math.round((m.getCenter().lng - stamp.lng) / 360) * 360
    const marker = new Marker({ element: element('guess'), anchor: 'bottom', draggable: !answer }).setLngLat([lng, stamp.lat]).addTo(m)
    marker.on('dragend', () => {
      const at = marker.getLngLat().wrap()
      live.current.onStamp({ lat: at.lat, lng: at.lng })
    })
    return () => { marker.remove() }
  }, [stamp, answer, attempt])

  // The reveal
  useEffect(() => {
    const m = map.current
    if (!m || state !== 'ready') return
    const source = m.getSource<GeoJSONSource>('flight')
    if (!answer || !stamp) {
      source?.setData({ type: 'FeatureCollection', features: [] })
      return
    }
    const line = arc(stamp, answer)
    const shift = Math.round((m.getCenter().lng - stamp.lng) / 360) * 360
    const moved = line.map(([lng, lat]) => [lng + shift, lat] as [number, number])
    source?.setData({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: moved } })
    const end = moved.at(-1)!
    const marker = new Marker({ element: element('answer'), anchor: 'bottom' }).setLngLat(end).addTo(m)
    const bounds = moved.reduce((b, p) => b.extend(p), new LngLatBounds(moved[0]!, moved[0]!))
    const fit = () => {
      m.resize()
      const wide = m.getContainer().clientWidth > 760
      const card = document.querySelector('.reveal')?.getBoundingClientRect()
      m.fitBounds(bounds, {
        padding: wide ? { top: 140, bottom: 60, left: 70, right: (card?.width ?? 360) + 80 } : { top: 135, left: 40, right: 40, bottom: (card?.height ?? 260) + 30 },
        maxZoom: 13, duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 900,
      })
    }
    const frame = requestAnimationFrame(fit)
    return () => { cancelAnimationFrame(frame); marker.remove() }
  }, [answer, state])

  useEffect(() => { map.current?.jumpTo({ center: [10, 20], zoom: 0.4 }) }, [round])

  return (
    <div className="guessmap">
      <div
        ref={box} className="guessmap-canvas"
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || !map.current || answer) return
          e.preventDefault()
          const at = LngLat.convert(map.current.getCenter()).wrap()
          onStamp({ lat: at.lat, lng: at.lng })
        }}
      />
      {!answer && <span className="crosshair" aria-hidden="true" />}
      {state === 'loading' && <p className="map-note" role="status">Unfolding the map</p>}
      {state === 'failed' && (
        <div className="map-note" role="alert">
          <p>The map did not load.</p>
          <button className="btn small" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
        </div>
      )}
    </div>
  )
}
