import '@fontsource-variable/anybody/standard.css'
import '@fontsource/averia-serif-libre/latin-400.css'
import '@fontsource/averia-serif-libre/latin-700.css'
import './styles.css'
import { createRoot } from 'react-dom/client'
import { App, Boundary } from './app.tsx'
import { returnTo } from './lib/router.ts'
import { SessionProvider } from './lib/session.tsx'
import { finishAuthLink } from './lib/supabase.ts'

const link = await finishAuthLink().catch(() => null)
if (link) {
  const target = link.route || (link.ok ? returnTo.take() : '')
  location.replace(`#/${target}`)
}
createRoot(document.getElementById('root')!).render(
  <Boundary><SessionProvider><App message={link?.message || null} /></SessionProvider></Boundary>,
)
