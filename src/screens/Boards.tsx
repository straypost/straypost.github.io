import { useState } from 'react'
import { Postmark } from '../art/Postmark.tsx'
import { api, explain } from '../lib/api.ts'
import { APP_NAME } from '../lib/config.ts'
import { dateLong } from '../lib/format.ts'
import { failureOf, useLoad } from '../lib/hooks.ts'
import { go, returnTo } from '../lib/router.ts'
import { useSession } from '../lib/session.tsx'
import { Board, FailureNotice, Page, Sorting } from './common.tsx'
import { DailyAction, useCountdown } from './Menu.tsx'

export function Daily() {
  const { user } = useSession()
  const { data, error, reload } = useLoad(() => api.daily(), user?.id ?? 'guest')
  const [problem, setProblem] = useState<string | null>(null)
  const left = useCountdown(data?.nextAt, reload)
  return (
    <Page title="Daily Post">
      {error && !data ? <FailureNotice code={error} retry={reload} /> : !data ? <Sorting text="Collecting the post" /> : (
        <div className="split">
          <section className="slip">
            <Postmark top={`${data.players} played`} bottom={APP_NAME} waves={false} lines={dateLong(data.day).split(' ').slice(0, 2)} className="slip-mark" />
            <p>{dateLong(data.day)}. The next post arrives in {left}.</p>
            {user && <dl><div><dt>Streak</dt><dd>{data.you.streak}</dd></div><div><dt>Best streak</dt><dd>{data.you.best}</dd></div></dl>}
            <DailyAction daily={data} onProblem={setProblem} />
            {problem && <p className="form-error" role="alert">{problem}</p>}
          </section>
          <section>
            <h2>Today’s leaderboard</h2>
            <Board rows={data.board} empty="Nobody has finished today’s cards yet. First place is open." />
          </section>
        </div>
      )}
    </Page>
  )
}

export function Chain({ slug }: { slug: string }) {
  const { user } = useSession()
  const { data, error, reload } = useLoad(() => api.chain(slug), `${slug}:${user?.id ?? 'guest'}`)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const play = async () => {
    if (!user) {
      returnTo.set(`chain/${slug}`)
      return go('sign-in')
    }
    setBusy(true)
    try {
      go(`play/${await api.start('chain', slug)}`)
    } catch (e) {
      setProblem(explain(failureOf(e)).text)
      setBusy(false)
    }
  }
  return (
    <Page title="Chain Letter">
      {error ? <FailureNotice code={error} retry={reload} /> : !data ? <Sorting text="Opening the letter" /> : (
        <div className="split">
          <section className="slip">
            <p className="from">From <strong>{data.from ?? 'a former player'}</strong></p>
            <p>Five cards, one attempt. Everyone on this chain sees the same photos.</p>
            {data.you.gameId
              ? <a className="btn" href={`#/play/${data.you.gameId}`}>{data.you.status === 'done' ? 'See your cards' : 'Finish your cards'}</a>
              : <button className="btn" onClick={play} disabled={busy}>{user ? 'Play these five' : 'Sign in to play these five'}</button>}
            {problem && <p className="form-error" role="alert">{problem}</p>}
          </section>
          <section>
            <h2>Everyone on this chain</h2>
            <Board rows={data.board} empty="Nobody has finished this chain yet." />
          </section>
        </div>
      )}
    </Page>
  )
}
