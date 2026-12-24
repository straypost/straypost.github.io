import type { ChainInfo, DailyInfo, ErrorCode, GameState, Mode } from '../../supabase/functions/_shared/types.ts'
import { supabase } from './supabase.ts'

export type Failure = ErrorCode | 'offline'
export class ApiError extends Error {
  code: Failure
  constructor(code: Failure) {
    super(code)
    this.code = code
  }
}

async function call<T>(fn: 'game' | 'account', body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(fn, { body })
  if (!error) return data as T
  const response: unknown = error.context
  if (response instanceof Response) {
    const reply = await response.json().catch(() => null)
    throw new ApiError((reply?.error as ErrorCode | undefined) ?? 'server')
  }
  throw new ApiError('offline')
}

const keyName = (gameId: string) => `pm:game:${gameId}`
const own = (gameId: string) => ({ gameId, guestKey: localStorage.getItem(keyName(gameId)) ?? undefined })

export const api = {
  async start(mode: Mode, slug?: string) {
    const started = await call<{ gameId: string; guestKey: string | null }>('game', { action: 'start', mode, slug })
    if (started.guestKey) {
      const old = Object.keys(localStorage).filter((k) => k.startsWith('pm:game:'))
      if (old.length > 20) old.forEach((k) => localStorage.removeItem(k))
      localStorage.setItem(keyName(started.gameId), started.guestKey)
    }
    return started.gameId
  },
  state: (id: string) => call<GameState>('game', { action: 'state', ...own(id) }),
  clue: (id: string, position: number) => call<GameState>('game', { action: 'clue', ...own(id), position }),
  guess: (id: string, position: number, imageId: string, at: { lat: number; lng: number }) =>
    call<GameState>('game', { action: 'guess', ...own(id), position, imageId, ...at }),
  broken: (id: string, position: number, imageId: string) =>
    call<{ swapped: boolean; state: GameState }>('game', { action: 'broken', ...own(id), position, imageId }),
  share: (id: string) => call<{ slug: string }>('game', { action: 'share', ...own(id) }),
  daily: () => call<DailyInfo>('game', { action: 'daily' }),
  chain: (slug: string) => call<ChainInfo>('game', { action: 'chain', slug }),
  deleteAccount: (confirm: string) => call<{ deleted: true }>('account', { action: 'delete', confirm }),
}

export function explain(code: Failure): { title: string; text: string } {
  switch (code) {
    case 'offline': return { title: 'No connection', text: 'We could not reach the sorting office. Check your connection and try again.' }
    case 'pool_empty': return { title: 'The mailbag is empty', text: 'No locations have been loaded into this game yet. The README explains how to seed them.' }
    case 'not_found': return { title: 'Nothing at this address', text: 'This game or link does not exist, or it belongs to someone else.' }
    case 'already_played': return { title: 'Already stamped', text: 'You have already played these five cards. Each account gets one attempt.' }
    case 'sign_in': return { title: 'Sign in to play this one', text: 'This mode keeps a score under your name, so it needs an account.' }
    default: return { title: 'Lost in the post', text: 'Something went wrong on our side. Your stamped cards are safe. Try again.' }
  }
}
