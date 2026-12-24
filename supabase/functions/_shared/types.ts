import type { Point } from './scoring.ts'

export type Mode = 'daily' | 'practice' | 'chain'

export interface RoundResult {
  position: number
  guess: Point
  answer: Point
  country: string
  continent: string
  imageId: string
  capturedAt: string | null
  distanceKm: number
  score: number
  clues: number
}
export interface OpenRound {
  position: number
  imageId: string
  clues: { used: number; continent?: string; letter?: string }
}
export interface GameState {
  id: string
  mode: Mode
  day: string | null
  slug: string | null
  results: RoundResult[]
  /** Null once all five cards are stamped. */
  open: OpenRound | null
  total: number
  owned: boolean
}
export interface BoardRow {
  rank: number
  name: string
  total: number
  you: boolean
  /** Per-card scores. Only sent to players who finished the same set. */
  scores?: number[]
}
export interface DailyInfo {
  day: string
  nextAt: string
  board: BoardRow[]
  players: number
  you: { status: 'signed-out' | 'new' | 'playing' | 'done'; gameId?: string; total?: number; streak: number; best: number }
}
export interface ChainInfo {
  slug: string
  from: string | null
  board: BoardRow[]
  you: { status: 'signed-out' | 'new' | 'playing' | 'done'; gameId?: string }
}
export type ErrorCode =
  | 'bad_request' | 'sign_in' | 'needs_name' | 'not_found' | 'already_played'
  | 'already_guessed' | 'moved' | 'pool_empty' | 'wrong_password' | 'server'
