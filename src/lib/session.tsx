import type { User } from '@supabase/supabase-js'
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { supabase } from './supabase.ts'

interface Session {
  /** False until we know whether somebody is signed in. */
  ready: boolean
  user: User | null
  name: string | null
  /** The name could not be loaded, which is different from not having one yet. */
  failed: boolean
  reload: () => Promise<void>
}
const Context = createContext<Session>({ ready: false, user: null, name: null, failed: false, reload: async () => {} })
export const useSession = () => useContext(Context)

export async function claimName(user: User, name: string): Promise<'ok' | 'taken' | 'invalid' | 'error'> {
  const { error } = await supabase.from('profiles').insert({ id: user.id, display_name: name })
  if (!error) return 'ok'
  return error.code === '23505' ? 'taken' : error.code === '23514' ? 'invalid' : 'error'
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [known, setKnown] = useState(false)
  const [profile, setProfile] = useState<{ id: string; name: string | null; failed: boolean } | null>(null)

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null)
      setKnown(true)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const id = user?.id
  const load = useCallback(async () => {
    if (!id) return
    const read = () => supabase.from('profiles').select('display_name').eq('id', id).maybeSingle()
    let { data, error } = await read()
    if (!data && !error) {
      // First visit after confirming: take the name chosen at sign-up, if it is still free.
      const { data: auth } = await supabase.auth.getUser()
      const wanted: unknown = auth.user?.user_metadata?.wanted_name
      if (auth.user && typeof wanted === 'string') {
        await claimName(auth.user, wanted)
        ;({ data, error } = await read())
      }
    }
    setProfile({ id, name: data?.display_name ?? null, failed: !!error })
  }, [id])
  useEffect(() => void load(), [load])

  const loaded = profile && profile.id === id ? profile : null
  return (
    <Context value={{ ready: known && (!id || !!loaded), user, name: loaded?.name ?? null, failed: loaded?.failed ?? false, reload: load }}>
      {children}
    </Context>
  )
}
