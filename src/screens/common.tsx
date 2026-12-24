import type { ReactNode } from 'react'
import { Icon } from '../art/icons.tsx'
import { Postmark } from '../art/Postmark.tsx'
import { explain, type Failure } from '../lib/api.ts'
import { APP_NAME } from '../lib/config.ts'
import type { BoardRow } from '../../supabase/functions/_shared/types.ts'
import { num } from '../lib/format.ts'
import { useSession } from '../lib/session.tsx'

export function TopBar() {
  const { user, name } = useSession()
  return (
    <header className="topbar">
      <a className="wordmark" href="#/">{APP_NAME}</a>
      <nav>
        {!user && <a href="#/sign-in">Sign in</a>}
        <a href="#/settings" className="with-icon"><Icon name="user" />{name ?? 'Settings'}</a>
      </nav>
    </header>
  )
}

export function Page({ title, children, className = '' }: { title: string; children: ReactNode; className?: string }) {
  return (
    <>
      <TopBar />
      <main className={`page ${className}`}>
        <h1>{title}</h1>
        {children}
      </main>
    </>
  )
}

export function Notice({ title, text, children, mark = 'Return to sender' }: { title: string; text: string; children?: ReactNode; mark?: string }) {
  return (
    <section className="notice" role="alert">
      <Postmark top={mark} bottom={APP_NAME} lines={['?']} className="notice-mark" />
      <h2>{title}</h2>
      <p>{text}</p>
      <div className="actions">{children}</div>
    </section>
  )
}
export function FailureNotice({ code, retry }: { code: Failure; retry?: () => void }) {
  return (
    <Notice {...explain(code)}>
      {retry && code !== 'not_found' && <button className="btn" onClick={retry}>Try again</button>}
      <a className="btn quiet" href="#/">Back to the menu</a>
    </Notice>
  )
}

export function Sorting({ text }: { text: string }) {
  return (
    <div className="sorting" role="status">
      <span className="sorting-cards" aria-hidden="true"><i /><i /><i /></span>
      <p>{text}</p>
    </div>
  )
}

export function Board({ rows, empty }: { rows: BoardRow[]; empty: string }) {
  if (!rows.length) return <p className="empty">{empty}</p>
  const cards = rows.some((r) => r.scores)
  return (
    <table className="board">
      <thead><tr><th scope="col">Rank</th><th scope="col">Player</th>{cards && <th scope="col" className="cards-col">Cards</th>}<th scope="col">Total</th></tr></thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.name} className={r.you ? 'you' : undefined}>
            <td>{r.rank}</td>
            <th scope="row">{r.name}{r.you && <span className="you-tag"> (you)</span>}</th>
            {cards && <td className="cards-col">{r.scores?.join(' · ')}</td>}
            <td>{num(r.total)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
