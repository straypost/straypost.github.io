import { DataProviderBase, S2GeometryProvider } from 'mapillary-js'

/**
 * Generated street scenes for development and tests, fed through the real MapillaryJS viewer.
 * Only loaded when VITE_IMAGERY=fixture. IDs look like "fixture-007", neighbours "fixture-007~1".
 */
const STEP_M = 10
const SPAN = 3
const parse = (id: string) => {
  const [base = id, offset = '0'] = id.split('~')
  return { base, offset: Number(offset) }
}
const seedOf = (s: string) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261)
const noise = (seed: number, n: number) => {
  let h = Math.imul(seed ^ Math.imul(n + 101, 374761393), 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

const palettes = [
  ['#e8d9c4', '#d98e6a', '#c9bda6', '#a9b7ad'], ['#f0ead8', '#e3b45f', '#9db4bd', '#c97b5a'],
  ['#cfd6d3', '#8fa2a0', '#dfc9a3', '#b06a50'], ['#f3e3d3', '#d77f7a', '#8fb0a5', '#e6c27a'],
].map((p) => p.map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) as [number, number, number]))

async function paint(id: string): Promise<ArrayBuffer> {
  const { base, offset } = parse(id)
  const seed = seedOf(base)
  const walls = palettes[seed % palettes.length]!
  const W = 2048, H = 1024, eye = 2.4, side = 8 + noise(seed, 1) * 4
  const img = new ImageData(W, H)
  const sunYaw = noise(seed, 2) * Math.PI * 2
  for (let y = 0; y < H; y++) {
    const pitch = (0.5 - (y + 0.5) / H) * Math.PI
    const tan = Math.tan(pitch)
    for (let x = 0; x < W; x++) {
      const yaw = ((x + 0.5) / W - 0.5) * Math.PI * 2
      const sin = Math.sin(yaw), cos = Math.cos(yaw)
      let rgb: [number, number, number] = [150 + 60 * (1 - Math.max(0, pitch)), 185 + 32 * (1 - Math.max(0, pitch)), 214 + 12 * (1 - Math.max(0, pitch))]
      const sun = Math.cos(yaw - sunYaw) * Math.cos(pitch - 0.6)
      if (sun > 0.97) rgb = rgb.map((c) => c + (255 - c) * ((sun - 0.97) / 0.03)) as typeof rgb
      const t = side / Math.max(1e-4, Math.abs(sin))
      const z = t * cos + offset * STEP_M
      const up = eye + t * tan
      const plot = Math.floor(z / 11) * 2 + (sin > 0 ? 1 : 0)
      const top = 5 + noise(seed, plot) * 9
      const gap = noise(seed, plot + 9000) > 0.86
      const haze = Math.min(1, t / 160)
      if (pitch < 0 && eye / -tan < t) {
        const d = eye / -tan
        const gx = d * sin, gz = d * cos + offset * STEP_M
        const ax = Math.abs(gx)
        rgb = ax < side * 0.55 ? [104, 106, 110] : ax < side * 0.58 ? [205, 202, 195] : [168, 163, 154]
        if (ax < 0.09 && ((gz % 5) + 5) % 5 < 2.5) rgb = [236, 232, 220]
        const grain = (noise(seed, Math.floor(gx * 6) * 733 + Math.floor(gz * 6)) - 0.5) * 12
        rgb = rgb.map((c) => c + grain) as typeof rgb
      } else if (!gap && up < top) {
        const wall = walls[Math.floor(noise(seed, plot + 500) * walls.length)]!
        const u = (((z % 11) + 11) % 11), v = up
        const window = (u % 2.6) > 0.8 && (u % 2.6) < 1.9 && (v % 3.1) > 1 && (v % 3.1) < 2.5
        const roof = v > top - 0.35
        const shade = sin > 0 ? 0.92 : 1.04
        rgb = (roof ? [122, 74, 58] : window ? [70, 88, 104] : wall).map((c) => c * shade) as typeof rgb
        rgb = rgb.map((c, i) => c + ([188, 205, 218][i]! - c) * haze) as typeof rgb
      } else if (pitch < 0.09 + 0.05 * Math.sin(yaw * 3 + seed) && pitch >= 0) rgb = [128, 154, 142]
      const i = (y * W + x) * 4
      img.data[i] = rgb[0]; img.data[i + 1] = rgb[1]; img.data[i + 2] = rgb[2]; img.data[i + 3] = 255
    }
  }
  const canvas = new OffscreenCanvas(W, H)
  canvas.getContext('2d')!.putImageData(img, 0, 0)
  return (await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.85 })).arrayBuffer()
}

export class FixtureProvider extends DataProviderBase {
  constructor() { super(new S2GeometryProvider(17)) }

  private position(id: string) {
    const { base, offset } = parse(id)
    // Invented coordinates: the answer never reaches the viewer.
    const seed = seedOf(base)
    return { lng: noise(seed, 7) * 100, lat: noise(seed, 8) * 50 + (offset * STEP_M) / 111_320 }
  }
  private sequence(id: string) {
    const { base } = parse(id)
    return Array.from({ length: SPAN * 2 + 1 }, (_, i) => (i === SPAN ? base : `${base}~${i - SPAN}`))
  }
  private image(id: string) {
    const at = this.position(id)
    return {
      id, geometry: at, computed_geometry: at, sequence: { id: `sequence-${parse(id).base}` },
      altitude: 2, computed_altitude: 2, atomic_scale: 1, captured_at: Date.UTC(2024, 4, 12),
      compass_angle: 0, computed_compass_angle: 0, computed_rotation: [Math.PI / 2, 0, 0],
      camera_type: 'spherical', camera_parameters: [], exif_orientation: 1, merge_id: '1',
      width: 2048, height: 1024, quality_score: 1, private: false,
      creator: { id: 'fixture', username: 'test-print' }, owner: { id: '' },
      cluster: { id: '', url: '' }, mesh: { id: '', url: 'mesh' }, thumb: { id: '', url: id },
    }
  }
  private readonly seen = new Set<string>()

  override async getCoreImages(cellId: string) {
    const images = [...this.seen].flatMap((base) => this.sequence(base)).map((id) => this.image(id))
      .filter((i) => this.geometry.lngLatToCellId(i.geometry) === cellId)
    return { cell_id: cellId, images }
  }
  override async getImages(ids: string[]) {
    ids.forEach((id) => this.seen.add(parse(id).base))
    return ids.map((id) => ({ node: id.includes('gone') ? (null as never) : this.image(id), node_id: id }))
  }
  override async getSpatialImages(ids: string[]) { return this.getImages(ids) }
  override async getSequence(id: string) {
    return { id, image_ids: this.sequence(id.replace('sequence-', '')) }
  }
  override getImageBuffer(url: string) { return paint(url) }
  override async getMesh() { return { faces: [], vertices: [] } }
  override async getCluster() { return { id: '', points: {}, reference: { lat: 0, lng: 0, alt: 0 } } }
  override setAccessToken() {}
}
