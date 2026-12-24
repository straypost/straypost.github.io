import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { ApiError, type Failure } from './api.ts'

export const failureOf = (e: unknown): Failure => (e instanceof ApiError ? e.code : 'server')

export function useOnline() {
  return useSyncExternalStore((fn) => {
    addEventListener('online', fn)
    addEventListener('offline', fn)
    return () => { removeEventListener('online', fn); removeEventListener('offline', fn) }
  }, () => navigator.onLine)
}

/** Loads something, and reloads it when the key changes or the connection comes back. */
export function useLoad<T>(load: () => Promise<T>, key: string) {
  const [state, set] = useState<{ key: string; data?: T; error?: Failure }>({ key })
  const fn = useRef(load)
  fn.current = load
  const online = useOnline()
  const run = useCallback(() => {
    let live = true
    set((s) => (s.key === key ? { ...s, error: undefined } : { key }))
    fn.current().then(
      (data) => live && set({ key, data }),
      (e) => live && set((s) => ({ ...s, key, error: failureOf(e) })),
    )
    return () => { live = false }
  }, [key])
  const offlineError = state.error === 'offline'
  useEffect(() => run(), [run])
  useEffect(() => { if (online && offlineError) run() }, [online]) // only when the connection returns
  return { data: state.key === key ? state.data : undefined, error: state.key === key ? state.error : undefined, reload: run }
}

export function useMedia(query: string) {
  return useSyncExternalStore((fn) => {
    const m = matchMedia(query)
    m.addEventListener('change', fn)
    return () => m.removeEventListener('change', fn)
  }, () => matchMedia(query).matches)
}
