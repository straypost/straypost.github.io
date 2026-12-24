import type { GameState } from '../../supabase/functions/_shared/types.ts'
import { MAX_ROUND, ROUNDS } from '../../supabase/functions/_shared/scoring.ts'

export const num = (n: number) => n.toLocaleString('en-GB')
export const dateLong = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
export const dateShort = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
export const monthYear = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })

export function distance(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m`
  if (km < 100) return `${km.toFixed(1)} km`
  return `${num(Math.round(km))} km`
}

export const modeName = { daily: 'Daily Post', practice: 'Loose Mail', chain: 'Chain Letter' } as const

/** The text people paste into a chat. Scores only: no countries, distances or photos. */
export function shareText(appName: string, game: Pick<GameState, 'mode' | 'day' | 'results' | 'total'>, url: string): string {
  const title = [appName, modeName[game.mode], game.day && dateShort(`${game.day}T00:00:00Z`)].filter(Boolean).join(', ')
  const rows = game.results.map((r) => {
    const filled = Math.round(r.score / 100)
    return `✉️ ${'■'.repeat(filled)}${'□'.repeat(10 - filled)} ${r.score}${r.clues ? ` (${r.clues} ${r.clues === 1 ? 'clue' : 'clues'})` : ''}`
  })
  return [title, ...rows, `${num(game.total)} of ${num(MAX_ROUND * ROUNDS)}`, url].join('\n')
}
