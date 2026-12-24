import 'mapillary-js/dist/mapillary.css'
import { CameraControls, CancelMapillaryError, Viewer } from 'mapillary-js'
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import { FIXTURE_IMAGERY, MAPILLARY_TOKEN } from '../lib/config.ts'

export interface PanoramaHandle { toStart: () => void }
interface Props {
  imageId: string
  onReady: (imageId: string) => void
  onFail: (imageId: string) => void
  ref?: Ref<PanoramaHandle>
}
const PATIENCE_MS = 25_000

export default function Panorama({ imageId, onReady, onFail, ref }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [viewer, setViewer] = useState<Viewer | null>(null)
  const [creator, setCreator] = useState<string | null>(null)
  const handlers = useRef({ onReady, onFail })
  handlers.current = { onReady, onFail }

  useEffect(() => {
    let made: Viewer | undefined
    let live = true
    void (async () => {
      const dataProvider = FIXTURE_IMAGERY ? new (await import('./fixture.ts')).FixtureProvider() : undefined
      if (!live || !box.current) return
      made = new Viewer({
        container: box.current,
        ...(dataProvider ? { dataProvider, imageTiling: false } : { accessToken: MAPILLARY_TOKEN }),
        cameraControls: CameraControls.Street,
        component: {
          cover: false,
          // Its links lead to the exact photo page, so the credit below replaces it.
          attribution: false,
          bearing: false,
          sequence: false,
          zoom: false,
        },
      })
      made.on('image', (e) => setCreator(e.image.creatorUsername))
      setViewer(made)
    })()
    return () => {
      live = false
      made?.remove()
      setViewer(null)
    }
  }, [])

  useEffect(() => {
    if (!viewer) return
    let settled = false
    const finish = (good: boolean) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      if (good) handlers.current.onReady(imageId)
      else handlers.current.onFail(imageId)
    }
    const timer = setTimeout(() => finish(false), PATIENCE_MS)
    viewer.moveTo(imageId).then(
      () => {
        if (settled) return
        viewer.setZoom(0)
        finish(true)
      },
      (e) => { if (!(e instanceof CancelMapillaryError)) finish(false) },
    )
    return () => { settled = true; clearTimeout(timer) }
  }, [viewer, imageId])

  useImperativeHandle(ref, () => ({
    toStart() {
      viewer?.moveTo(imageId).then(() => { viewer.setCenter([0.5, 0.5]); viewer.setZoom(0) }, () => {})
    },
  }), [viewer, imageId])

  return (
    <div className="pano">
      <div ref={box} className="pano-view" role="application" aria-label="Street photo. Use the arrow keys to look around and move." />
      <div className="pano-credit">
        <a href="https://www.mapillary.com/" target="_blank" rel="noreferrer" aria-label="Mapillary">
          <span className="mapillary-attribution-logo" />
        </a>
        <span>{creator ? `Photo by ${creator}` : 'Photo by Mapillary contributors'}</span>
        <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA</a>
      </div>
    </div>
  )
}
