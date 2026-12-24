import { useEffect, useState } from 'react'
import { Postmark } from '../art/Postmark.tsx'
import { Stamp } from '../art/Stamp.tsx'
import { api, explain } from '../lib/api.ts'
import { APP_NAME, TAGLINE } from '../lib/config.ts'
import { dateLong, num } from '../lib/format.ts'
import { failureOf, useLoad } from '../lib/hooks.ts'
import { go, returnTo } from '../lib/router.ts'
import { useSession } from '../lib/session.tsx'
import type { DailyInfo } from '../../supabase/functions/_shared/types.ts'
import { TopBar } from './common.tsx'

export function useCountdown(until: string | undefined, onZero: () => void) {
  const [now, setNow] = useState(Date.now)
  const left = until ? Math.max(0, Date.parse(until) - now) : null
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [])
  useEffect(() => { if (left === 0) onZero() }, [left === 0])
  if (left === null) return null
  const minutes = Math.ceil(left / 60_000)
  return minutes >= 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes} min`
}

export function DailyAction({ daily, onProblem }: { daily: DailyInfo; onProblem: (text: string) => void }) {
  const [busy, setBusy] = useState(false)
  const { you } = daily
  if (you.status === 'done') return <a className="btn" href={`#/play/${you.gameId}`}>See your cards, {num(you.total!)} points</a>
  if (you.status === 'playing') return <a className="btn" href={`#/play/${you.gameId}`}>Finish today’s cards</a>
  return (
    <button className="btn" disabled={busy} onClick={async () => {
      if (you.status === 'signed-out') {
        returnTo.set('daily')
        return go('sign-in')
      }
      setBusy(true)
      try {
        go(`play/${await api.start('daily')}`)
      } catch (e) {
        onProblem(explain(failureOf(e)).text)
        setBusy(false)
      }
    }}>
      {you.status === 'signed-out' ? 'Sign in and open it' : busy ? 'Opening' : 'Open today’s post'}
    </button>
  )
}

/** Handwriting somebody dragged a wet thumb across. */
const Smudge = () => (
  <svg viewBox="0 0 330 74" className="smudge" aria-hidden="true">
    <defs>
      <filter id="smear" x="-10%" y="-30%" width="120%" height="160%">
        <feTurbulence type="fractalNoise" baseFrequency=".012 .09" numOctaves="3" seed="9" />
        <feDisplacementMap in="SourceGraphic" scale="26" />
        <feGaussianBlur stdDeviation="3.4 .7" />
      </filter>
    </defs>
    <g fill="none" stroke="currentColor" strokeLinecap="round" filter="url(#smear)" transform="scale(1.6 1)">
      <path strokeWidth="4" d="M8 26c8-22 14-18 10 2s8 8 12-4 10-8 8 2 8 6 14-4 10-6 8 2 12 6 20-6c6-14 12-14 8 2s8 8 16-2 12-6 10 2 16 4 22-6 10-4 8 4" />
      <path strokeWidth="4" d="M10 60c6-14 14-16 12-2s10 6 14-4 12-6 10 2 10 4 18-4 10-4 10 2 14 6 24-6 12-2 10 4 12 2 18-4" />
    </g>
    <path d="M60 14q120 10 226 2M44 38q130 14 220 0M70 60q80 6 150-2" stroke="currentColor" strokeWidth="13" opacity=".13" strokeLinecap="round" fill="none" />
  </svg>
)

export function Menu() {
  const { user } = useSession()
  const daily = useLoad(() => api.daily(), user?.id ?? 'guest')
  const [problem, setProblem] = useState<string | null>(null)
  const [starting, setStarting] = useState(false)
  const left = useCountdown(daily.data?.nextAt, daily.reload)
  const today = new Date()
  const loose = async () => {
    setStarting(true)
    setProblem(null)
    try {
      go(`play/${await api.start('practice')}`)
    } catch (e) {
      setProblem(explain(failureOf(e)).text)
      setStarting(false)
    }
  }
  const streak = daily.data?.you.streak ?? 0
  return (
    <>
      <TopBar />
      <main className="desk">
        <section className="envelope">
          <div className="envelope-face">
            <div className="envelope-title">
              <h1>{APP_NAME}</h1>
              <p>{TAGLINE}</p>
            </div>
            <div className="franking" aria-hidden="true">
              <Stamp value="5" className="franking-stamp" />
              <Postmark top="Daily Post" bottom="00:00 UTC" className="franking-mark"
                lines={[String(today.getUTCDate()), today.toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' }).toUpperCase()]} />
            </div>
            <div className="sheet" aria-hidden="true">
              <Stamp scene="Europe" value="746" /><Stamp scene="Oceania" value="1000" /><Stamp scene="South America" value="382" />
            </div>
            <div className="address">
              <Smudge />
              <h2>Daily Post</h2>
              <p>{daily.data ? dateLong(daily.data.day) : dateLong(today.toISOString().slice(0, 10))}. Five photos, the same for everyone, one attempt.</p>
              {daily.data ? <DailyAction daily={daily.data} onProblem={setProblem} />
                : daily.error ? <button className="btn" onClick={daily.reload}>Could not load, try again</button>
                  : <button className="btn" disabled>Collecting the post</button>}
              <p className="address-foot">
                {streak > 0 && <strong>{streak}-day streak</strong>}
                <a href="#/daily">Leaderboard</a>
                {left && <span>Next post in {left}</span>}
              </p>
            </div>
          </div>
        </section>
        {problem && <p className="form-error" role="alert">{problem}</p>}
        <div className="letters">
          <section className="letter loose">
            <h2>Loose Mail</h2>
            <p>Practice for as long as you like, five cards at a time. No account needed.</p>
            <button className="btn quiet" onClick={loose} disabled={starting}>{starting ? 'Sorting' : 'Grab five cards'}</button>
          </section>
          <section className="letter chain">
            <h2>Chain Letter</h2>
            <p>Finish a Loose Mail set, then send the same five cards to your friends and compare results.</p>
            <ChainOpener />
          </section>
        </div>
        <footer className="colophon"><a href="#/about">Credits and privacy</a></footer>
      </main>
    </>
  )
}

function ChainOpener() {
  const [text, setText] = useState('')
  const [bad, setBad] = useState(false)
  return (
    <form className="inline-form" onSubmit={(e) => {
      e.preventDefault()
      const slug = text.trim().match(/([a-z0-9]{10})\/?$/)?.[1]
      if (slug) go(`chain/${slug}`)
      else setBad(true)
    }}>
      <label className="sr" htmlFor="chain">Chain link</label>
      <input id="chain" value={text} onChange={(e) => { setText(e.target.value); setBad(false) }} placeholder="Paste a chain link" autoComplete="off" aria-invalid={bad} aria-describedby="chain-error" />
      <button className="btn quiet">Open</button>
      <p id="chain-error" className="field-error" aria-live="polite">{bad && 'That does not look like a chain link.'}</p>
    </form>
  )
}
