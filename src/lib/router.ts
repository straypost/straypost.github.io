import { useSyncExternalStore } from 'react'

const read = () => location.hash.replace(/^#\/?/, '')
const subscribe = (fn: () => void) => {
  addEventListener('hashchange', fn)
  return () => removeEventListener('hashchange', fn)
}
export const useRoute = () => useSyncExternalStore(subscribe, read)
export const go = (path: string, replace = false) => {
  if (replace) location.replace(`#/${path}`)
  else location.hash = `/${path}`
}

/** Where to go after signing in. Kept in localStorage because the email link opens a new tab. */
export const returnTo = {
  set: (path: string) => localStorage.setItem('pm:return', path),
  take: () => {
    const path = localStorage.getItem('pm:return') ?? ''
    localStorage.removeItem('pm:return')
    return path
  },
}
