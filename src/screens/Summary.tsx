import { useState } from 'react'
import type { GameState } from '../../supabase/functions/_shared/types.ts'
import { MAX_ROUND, ROUNDS } from '../../supabase/functions/_shared/scoring.ts'
import { Icon } from '../art/icons.tsx'
import { Postmark } from '../art/Postmark.tsx'
import { Stamp } from '../art/Stamp.tsx'
import { api, explain } from '../lib/api.ts'
import { APP_NAME, HOME_URL } from '../lib/config.ts'
import { dateLong, distance, modeName, num, shareText } from '../lib/format.ts'
import { failureOf, useLoad } from '../lib/hooks.ts'
import { go, returnTo } from '../lib/router.ts'
import { useSession } from '../lib/session.tsx'
import { Board, TopBar } from './common.tsx'
import { photoPage } from './Play.tsx'

export async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

export function Summary({ game }: { game: GameState }) {
  const { user } = useSession()
  const [copied, setCopied] = useState<'result' | 'link' | null>(null)
  const [manual, setManual] = useState<string | null>(null)
  const [slug, setSlug] = useState(game.slug)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const chainUrl = slug && `${HOME_URL}#/chain/${slug}`
  const board = useLoad(async () => {
    if (game.mode === 'daily') return (await api.daily()).board
    return slug ? (await api.chain(slug)).board : []
  }, slug ?? game.mode)

  const put = async (what: 'result' | 'link', text: string) => {
    if (await copy(text)) setCopied(what)
    else setManual(text)
  }
  const again = async () => {
    setBusy(true)
    try {
      go(`play/${await api.start('practice')}`)
    } catch (e) {
      setProblem(explain(failureOf(e)).text)
      setBusy(false)
    }
  }
  const share = async () => {
    if (!user) {
      returnTo.set(`play/${game.id}`)
      return go('sign-in')
    }
    setBusy(true)
    try {
      const made = await api.share(game.id)
      setSlug(made.slug)
      await put('link', `${HOME_URL}#/chain/${made.slug}`)
    } catch (e) {
      setProblem(explain(failureOf(e)).text)
    }
    setBusy(false)
  }

  return (
    <>
      <TopBar />
      <main className="page summary">
        <header className="summary-head">
          <div>
            <p className="mode">{modeName[game.mode]}{game.day && `, ${dateLong(game.day)}`}</p>
            <h1>{num(game.total)}<span> of {num(MAX_ROUND * ROUNDS)}</span></h1>
          </div>
          <div className="actions">
            <button className="btn" onClick={() => put('result', shareText(APP_NAME, game, chainUrl ?? HOME_URL))}>
              <Icon name="copy" />{copied === 'result' ? 'Copied' : 'Copy result'}
            </button>
            {game.mode === 'practice' && !slug && (
              <button className="btn quiet" onClick={share} disabled={busy}><Icon name="link" />{user ? 'Send as a chain letter' : 'Sign in to send as a chain letter'}</button>
            )}
            {chainUrl && (
              <button className="btn quiet" onClick={() => put('link', chainUrl)}><Icon name="link" />{copied === 'link' ? 'Link copied' : 'Copy chain link'}</button>
            )}
          </div>
        </header>
        {problem && <p className="form-error" role="alert">{problem}</p>}
        {manual && <label className="manual">Copy this by hand<textarea readOnly value={manual} rows={8} onFocus={(e) => e.target.select()} /></label>}

        <ol className="stack">
          {game.results.map((r) => (
            <li key={r.position} className="card">
              <div className="card-face">
                <Stamp scene={r.continent} value={String(r.score)} className="card-stamp" />
                <Postmark top={r.country} bottom={APP_NAME} lines={[String(r.position)]} className="card-mark" />
                <h2>{r.country}</h2>
                <p>{distance(r.distanceKm)} away{r.clues > 0 && `, ${r.clues} ${r.clues === 1 ? 'clue' : 'clues'}`}</p>
                <a href={photoPage(r.imageId)} target="_blank" rel="noreferrer">Photo</a>
              </div>
            </li>
          ))}
        </ol>

        {(game.mode === 'daily' || slug) && (
          <section className="results-board">
            <h2>{game.mode === 'daily' ? 'Today’s leaderboard' : 'Everyone on this chain'}</h2>
            {board.data ? <Board rows={board.data} empty="No finished sets yet." /> : board.error ? <p className="empty">The board did not load.</p> : <p className="empty">Fetching the board</p>}
          </section>
        )}
        <div className="actions after">
          <button className="btn quiet" onClick={again} disabled={busy}>Play Loose Mail</button>
          <a className="btn quiet" href="#/">Back to the menu</a>
        </div>
      </main>
    </>
  )
}
