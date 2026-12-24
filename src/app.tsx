import { Component, useEffect, useState, type ReactNode } from 'react'
import { missingConfig } from './lib/config.ts'
import { useOnline } from './lib/hooks.ts'
import { useRoute } from './lib/router.ts'
import { useSession } from './lib/session.tsx'
import { About, ClaimName, Forgot, NewPassword, Settings, SignIn, SignUp } from './screens/Account.tsx'
import { Chain, Daily } from './screens/Boards.tsx'
import { Notice } from './screens/common.tsx'
import { Menu } from './screens/Menu.tsx'
import { Play } from './screens/Play.tsx'

function Screen() {
  const [page = '', arg = ''] = useRoute().split('/')
  const { ready, user, name } = useSession()
  useEffect(() => { scrollTo(0, 0) }, [page, arg])
  if (page === 'about') return <About />
  if (page === 'new-password') return <NewPassword />
  if (ready && user && !name) return <ClaimName />
  switch (page) {
    case '': return <Menu />
    case 'play': return <Play id={arg} key={`${arg}:${user?.id}`} />
    case 'daily': return <Daily />
    case 'chain': return <Chain slug={arg} />
    case 'sign-in': return <SignIn />
    case 'sign-up': return <SignUp />
    case 'forgot': return <Forgot />
    case 'settings': return <Settings />
  }
  return <main className="page"><Notice title="No such address" text="There is nothing at this link."><a className="btn" href="#/">Back to the menu</a></Notice></main>
}

export class Boundary extends Component<{ children: ReactNode }, { broke: boolean }> {
  override state = { broke: false }
  static getDerivedStateFromError() { return { broke: true } }
  override render() {
    if (!this.state.broke) return this.props.children
    return <main className="page"><Notice title="The page tore" text="Something broke on this screen. Reloading usually fixes it, and stamped cards are saved."><button className="btn" onClick={() => location.reload()}>Reload</button></Notice></main>
  }
}

export function App({ message }: { message: string | null }) {
  const online = useOnline()
  const [note, setNote] = useState(message)
  const route = useRoute()
  const [firstRoute] = useState(route)
  useEffect(() => { if (route !== firstRoute) setNote(null) }, [route])
  if (missingConfig.length) {
    return <main className="page"><Notice title="Not set up yet" text={`This copy of the game is missing: ${missingConfig.join(', ')}. The README explains where each value comes from.`} /></main>
  }
  return (
    <>
      {!online && <p className="offline" role="status">You are offline. Playing continues when the connection returns.</p>}
      {note && <p className="banner" role="status">{note}<button onClick={() => setNote(null)}>Dismiss</button></p>}
      <Screen />
    </>
  )
}
