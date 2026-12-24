import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import type { GameState, RoundResult } from '../../supabase/functions/_shared/types.ts'
import { MAX_CLUES, ROUNDS, type Point } from '../../supabase/functions/_shared/scoring.ts'
import { Icon } from '../art/icons.tsx'
import { Postmark } from '../art/Postmark.tsx'
import { Stamp } from '../art/Stamp.tsx'
import { api, type Failure } from '../lib/api.ts'
import { APP_NAME } from '../lib/config.ts'
import { distance, modeName, monthYear, num } from '../lib/format.ts'
import { failureOf, useLoad, useOnline } from '../lib/hooks.ts'
import { sound, thump, useSound } from '../lib/sound.ts'
import type { PanoramaHandle } from '../panorama/Panorama.tsx'
import { FailureNotice, Sorting } from './common.tsx'
import { Summary } from './Summary.tsx'

const Panorama = lazy(() => import('../panorama/Panorama.tsx'))
const GuessMap = lazy(() => import('../map/GuessMap.tsx'))
export const photoPage = (id: string) => `https://www.mapillary.com/app/?pKey=${encodeURIComponent(id)}&focus=photo`

export function Play({ id }: { id: string }) {
  const { data, error, reload } = useLoad(() => api.state(id), id)
  if (error) return <main className="page"><FailureNotice code={error} retry={reload} /></main>
  if (!data) return <main className="page"><Sorting text="Sorting your cards" /></main>
  return <Table key={id} initial={data} />
}

function Table({ initial }: { initial: GameState }) {
  const [game, setGame] = useState(initial)
  const [showing, setShowing] = useState<RoundResult | null>(null)
  if (!showing && !game.open) return <Summary game={game} />
  return <Round game={game} setGame={setGame} showing={showing} setShowing={setShowing} />
}

const problems: Partial<Record<Failure, string>> = {
  offline: 'No connection. Your stamp is still in place, so try again when you are back online.',
  already_guessed: 'This card was already stamped, perhaps in another tab.',
}

function Round({ game, setGame, showing, setShowing }: {
  game: GameState; setGame: (g: GameState) => void; showing: RoundResult | null; setShowing: (r: RoundResult | null) => void
}) {
  // While a result is on screen the next photo already loads behind it.
  const open = game.open
  const position = showing?.position ?? open!.position
  const [stamp, setStamp] = useState<Point | null>(null)
  const [mapOpen, setMapOpen] = useState(false)
  const [busy, setBusy] = useState<'guess' | 'clue' | 'swap' | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [readyId, setReadyId] = useState<string | null>(null)
  const [failedId, setFailedId] = useState<string | null>(null)
  const [retry, setRetry] = useState(0)
  const [mapReady, setMapReady] = useState(false)
  const pano = useRef<PanoramaHandle>(null)
  const panel = useRef<HTMLDivElement>(null)
  const nextButton = useRef<HTMLButtonElement>(null)
  /** Set when the map is opened on purpose. Opening it by hovering must not move the focus. */
  const focusMap = useRef(false)
  const online = useOnline()
  const soundOn = useSound()

  /** Runs one request at a time. When the game moved on elsewhere, catches up with it. */
  const run = useCallback(async (kind: NonNullable<typeof busy>, work: () => Promise<void>) => {
    setBusy(kind)
    setProblem(null)
    try {
      await work()
    } catch (e) {
      const code = failureOf(e)
      setProblem(problems[code] ?? 'That did not go through. Try again.')
      if (code === 'already_guessed' || code === 'moved') {
        if (code === 'moved') setProblem('This photo was replaced with a new one. Have another look.')
        setStamp(null)
        await api.state(game.id).then(setGame, () => {})
      }
    } finally {
      setBusy(null)
    }
  }, [game.id, setGame])

  const guess = () => stamp && open && !busy && run('guess', async () => {
    const next = await api.guess(game.id, open.position, open.imageId, stamp)
    thump()
    setGame(next)
    setMapOpen(false)
    setShowing(next.results.find((r) => r.position === open.position)!)
  })
  const clue = () => open && !busy && run('clue', async () => setGame(await api.clue(game.id, open.position)))
  const swap = useCallback((imageId: string) => {
    if (!open || open.imageId !== imageId) return
    if (!navigator.onLine) return setFailedId(imageId)
    void run('swap', async () => {
      const reply = await api.broken(game.id, open.position, imageId).catch((e) => { setFailedId(imageId); throw e })
      if (reply.swapped) {
        setGame(reply.state)
        setProblem('That photo was missing, so we swapped in another. No points lost.')
      } else setFailedId(imageId)
    })
  }, [open, game.id, run, setGame])

  const next = () => {
    setShowing(null)
    setStamp(null)
    setProblem(null)
  }

  useEffect(() => { if (showing) nextButton.current?.focus({ preventScroll: true }) }, [showing])
  useEffect(() => { if (online && failedId) { setFailedId(null); setRetry((n) => n + 1) } }, [online])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || showing) return
      if (e.key === 'm') { focusMap.current = true; setMapOpen((o) => !o) }
      else if (e.key === 'r') pano.current?.toStart()
      else if (e.key === 'Escape') setMapOpen(false)
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [showing])
  useEffect(() => {
    if (!mapOpen) focusMap.current = false
    // The map may still be loading when it is opened. Then the focus follows once it exists.
    const canvas = panel.current?.querySelector<HTMLElement>('canvas')
    if (!focusMap.current || !canvas) return
    canvas.focus()
    focusMap.current = false
  }, [mapOpen, mapReady])

  const hover = matchMedia('(hover: hover)').matches
  const loading = open && readyId !== open.imageId && failedId !== open.imageId

  return (
    <main className={`round ${showing ? 'is-showing' : ''}`} aria-label={`${modeName[game.mode]}, card ${position} of ${ROUNDS}`}>
      <h1 className="sr">{modeName[game.mode]}, card {position} of {ROUNDS}</h1>
      {open && (
        <div className="stage" inert={!!showing}>
          <Suspense>
            <Panorama
              key={retry} ref={pano} imageId={open.imageId}
              onReady={(id) => { setReadyId(id); setFailedId(null) }} onFail={swap}
            />
          </Suspense>
          {loading && !showing && <div className="veil"><Sorting text={busy === 'swap' ? 'Finding another card' : 'Developing the photo'} /></div>}
          {failedId === open.imageId && !showing && (
            <div className="veil">
              <div className="notice" role="alert">
                <h2>{online ? 'The photo is not arriving' : 'You are offline'}</h2>
                <p>{online ? 'The photo still exists, but it will not load here. Your round is safe.' : 'The round continues when your connection returns.'}</p>
                <button className="btn" onClick={() => { setFailedId(null); setRetry((n) => n + 1) }}>Try again</button>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="hud">
        <a className="chip" href="#/" aria-label="Leave and go to the menu"><Icon name="home" /></a>
        <p className="chip label">Card {position} of {ROUNDS}<span className="hud-total">{num(game.total)}</span></p>
        <button className="chip" onClick={sound.toggle} aria-pressed={soundOn} aria-label="Stamp sound"><Icon name={soundOn ? 'sound' : 'mute'} /></button>
      </div>

      {!showing && open && (
        <div className="tools">
          <button className="chip" onClick={() => pano.current?.toStart()} aria-label="Back to start"><Icon name="start" /><span className="wide-only">Back to start</span></button>
          <button className="chip" onClick={clue} disabled={!!busy || open.clues.used >= MAX_CLUES}>
            <Icon name="clue" />{open.clues.used === 0 ? 'Unsmudge continent' : open.clues.used === 1 ? 'Unsmudge first letter' : 'No clues left'}
            {open.clues.used < MAX_CLUES && <small>−20%</small>}
          </button>
          {open.clues.used > 0 && (
            <p className="clues" aria-live="polite">
              <span>{open.clues.continent}</span>
              {open.clues.letter && <span>Country starts with <b>{open.clues.letter}</b></span>}
            </p>
          )}
        </div>
      )}

      <div
        ref={panel}
        className={`mapfold ${mapOpen ? 'is-open' : ''} ${stamp ? 'has-stamp' : ''}`}
        onPointerEnter={(e) => { if (hover && e.pointerType === 'mouse' && !showing) setMapOpen(true) }}
        onPointerLeave={(e) => { if (hover && e.pointerType === 'mouse' && e.buttons === 0) setMapOpen(false) }}
      >
        <div className="mapfold-sheet">
          <Suspense fallback={<p className="map-note">Unfolding the map</p>}>
            <GuessMap stamp={showing?.guess ?? stamp} onStamp={setStamp} answer={showing?.answer ?? null} round={position} onReady={setMapReady} />
          </Suspense>
          {!mapOpen && !showing && (
            <button className="mapfold-open" onClick={() => { focusMap.current = true; setMapOpen(true) }}><Icon name="map" />Open the map</button>
          )}
          {mapOpen && !showing && (
            <button className="chip mapfold-close" onClick={() => setMapOpen(false)} aria-label="Fold the map"><Icon name="close" /></button>
          )}
        </div>
        {!showing && (stamp || mapOpen) && (
          <button className="btn stampit" disabled={!stamp || !!busy} onClick={guess}>
            {busy === 'guess' ? 'Stamping' : stamp ? 'Stamp it' : 'Pick a spot on the map'}
          </button>
        )}
      </div>

      {problem && !showing && <p className="toast" role="alert">{problem}</p>}

      {showing && (
        <section className="reveal" aria-live="polite">
          <div className="reveal-art">
            <Stamp scene={showing.continent} value={String(showing.score)} className="reveal-stamp" />
            <Postmark top={showing.country} bottom={APP_NAME} lines={[distance(showing.distanceKm)]} className="lands" />
          </div>
          <h2>{showing.country}</h2>
          <dl>
            <div><dt>Distance</dt><dd>{distance(showing.distanceKm)}</dd></div>
            <div><dt>Score</dt><dd>{num(showing.score)}</dd></div>
            {showing.clues > 0 && <div><dt>Clues</dt><dd>−{showing.clues * 20}%</dd></div>}
          </dl>
          <p className="fine">
            {showing.capturedAt && `Taken in ${monthYear(showing.capturedAt)}. `}
            <a href={photoPage(showing.imageId)} target="_blank" rel="noreferrer">See this photo on Mapillary</a>
          </p>
          <button ref={nextButton} className="btn" onClick={next}>{game.open ? 'Next card' : 'See your five cards'}</button>
        </section>
      )}
    </main>
  )
}
