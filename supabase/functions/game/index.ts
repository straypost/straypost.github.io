import { admin, caller, Refusal, serve } from '../_shared/http.ts'
import { distanceKm, MAX_CLUES, scoreGuess } from '../_shared/scoring.ts'
import { nextPostAt, streaks, utcDay } from '../_shared/days.ts'
import { checkImage } from '../_shared/imagery.ts'
import type { BoardRow, ChainInfo, DailyInfo, GameState, Mode, RoundResult } from '../_shared/types.ts'

type Body = Record<string, unknown>
interface Location {
  id: number; image_id: string; lat: number; lng: number
  country: string; continent: string; captured_at: string | null
}
interface GameRow {
  id: string; set_id: string; mode: Mode; user_id: string | null; guest_hash: string | null
  finished_at: string | null; total: number | null
  sets: { day: string | null; slug: string | null }
}
interface RoundRow {
  position: number; clues: number; guess_lat: number; guess_lng: number
  distance_km: number; score: number; guessed_at: string | null; locations: Location | null
}
const LOCATION = 'id, image_id, lat, lng, country, continent, captured_at'

/** Unwraps a Supabase response and turns database errors into exceptions. */
async function ok<T>(query: PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>): Promise<T> {
  const { data, error } = await query
  if (error) {
    if (error.message.includes('pool_empty')) throw new Refusal('pool_empty', 503)
    throw Object.assign(new Error(error.message), { code: error.code })
  }
  return data as T
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
const uuid = (v: unknown) => {
  if (typeof v !== 'string' || !UUID.test(v)) throw new Refusal('bad_request')
  return v
}
const coordinate = (v: unknown, limit: number) => {
  if (typeof v !== 'number' || !Number.isFinite(v) || Math.abs(v) > limit) throw new Refusal('bad_request')
  return v
}
const slugOf = (v: unknown) => {
  if (typeof v !== 'string' || !/^[a-z0-9]{10}$/.test(v)) throw new Refusal('not_found', 404)
  return v
}
async function sha256(text: string) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}
function randomSlug() {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789' // 31 letters without look-alikes
  let out = ''
  while (out.length < 10) {
    for (const b of crypto.getRandomValues(new Uint8Array(16))) if (b < 248 && out.length < 10) out += abc[b % 31]
  }
  return out
}

async function player(req: Request) {
  const user = await caller(req)
  if (!user) return null
  const profile = await ok<{ id: string } | null>(admin.from('profiles').select('id').eq('id', user.id).maybeSingle())
  return { id: user.id, named: !!profile }
}
async function namedPlayer(req: Request) {
  const p = await player(req)
  if (!p) throw new Refusal('sign_in', 401)
  if (!p.named) throw new Refusal('needs_name', 403)
  return p
}

/** Loads a game only for its owner: the signed-in player, or the guest holding its key. */
async function ownGame(body: Body, req: Request): Promise<GameRow> {
  const game = await ok<GameRow | null>(admin.from('games')
    .select('id, set_id, mode, user_id, guest_hash, finished_at, total, sets (day, slug)')
    .eq('id', uuid(body.gameId)).maybeSingle())
  if (!game) throw new Refusal('not_found', 404)
  const mine = game.user_id
    ? (await caller(req))?.id === game.user_id
    : typeof body.guestKey === 'string' && (await sha256(body.guestKey)) === game.guest_hash
  if (!mine) throw new Refusal('not_found', 404)
  return game
}

const slot = (setId: string, position: number) => ok<{ locations: Location }>(admin.from('set_slots')
  .select(`locations (${LOCATION})`).eq('set_id', setId).eq('position', position).single()).then((r) => r.locations)

async function stateOf(game: GameRow): Promise<GameState> {
  const rounds = await ok<RoundRow[]>(admin.from('rounds')
    .select(`position, clues, guess_lat, guess_lng, distance_km, score, guessed_at, locations (${LOCATION})`)
    .eq('game_id', game.id).order('position'))
  const results: RoundResult[] = rounds.filter((r) => r.locations).map((r) => ({
    position: r.position,
    guess: { lat: r.guess_lat, lng: r.guess_lng },
    answer: { lat: r.locations!.lat, lng: r.locations!.lng },
    country: r.locations!.country,
    continent: r.locations!.continent,
    imageId: r.locations!.image_id,
    capturedAt: r.locations!.captured_at,
    distanceKm: r.distance_km,
    score: r.score,
    clues: r.clues,
  }))
  const next = rounds.find((r) => !r.guessed_at)
  let open: GameState['open'] = null
  if (next) {
    const where = await slot(game.set_id, next.position)
    open = {
      position: next.position,
      imageId: where.image_id,
      clues: {
        used: next.clues,
        ...(next.clues > 0 && { continent: where.continent }),
        ...(next.clues > 1 && { letter: where.country[0] }),
      },
    }
  }
  return {
    id: game.id, mode: game.mode, day: game.sets.day, slug: game.sets.slug, results, open,
    total: results.reduce((sum, r) => sum + r.score, 0), owned: !!game.user_id,
  }
}

async function board(setId: string, me: string | null, detailed: boolean): Promise<BoardRow[]> {
  const rows = await ok<{ user_id: string; total: number; profiles: { display_name: string }; rounds: { position: number; score: number }[] }[]>(
    admin.from('games').select('user_id, total, profiles!games_user_id_fkey (display_name), rounds (position, score)')
      .eq('set_id', setId).not('finished_at', 'is', null).not('user_id', 'is', null)
      .order('total', { ascending: false }).order('finished_at').limit(200))
  let rank = 0
  const all = rows.map((r, i) => {
    if (i === 0 || r.total !== rows[i - 1]!.total) rank = i + 1
    return {
      rank, name: r.profiles.display_name, total: r.total, you: r.user_id === me,
      ...(detailed && { scores: r.rounds.sort((a, b) => a.position - b.position).map((x) => x.score) }),
    }
  })
  return all.filter((r, i) => i < 50 || r.you)
}

const myGame = (setId: string, me: string) => ok<{ id: string; total: number | null; finished_at: string | null } | null>(
  admin.from('games').select('id, total, finished_at').eq('set_id', setId).eq('user_id', me).maybeSingle())

const actions: Record<string, (body: Body, req: Request) => Promise<unknown>> = {
  async start(body, req) {
    if (body.mode === 'practice') {
      const me = await player(req)
      if (me && !me.named) throw new Refusal('needs_name', 403)
      if (Math.random() < 0.02) await admin.rpc('sweep_guest_games')
      const guestKey = me ? null : crypto.randomUUID() + crypto.randomUUID()
      const set = await ok<string>(admin.rpc('create_set', { p_kind: 'practice', p_day: null, p_user: me?.id ?? null }))
      const gameId = await ok<string>(admin.rpc('start_game', {
        p_set: set, p_mode: 'practice', p_user: me?.id ?? null, p_guest_hash: guestKey && await sha256(guestKey),
      }))
      return { gameId, guestKey }
    }
    const me = await namedPlayer(req)
    let set: string
    if (body.mode === 'daily') {
      set = await ok<string>(admin.rpc('create_set', { p_kind: 'daily', p_day: utcDay(new Date()), p_user: null }))
    } else if (body.mode === 'chain') {
      const found = await ok<{ id: string } | null>(admin.from('sets').select('id').eq('slug', slugOf(body.slug)).maybeSingle())
      if (!found) throw new Refusal('not_found', 404)
      set = found.id
    } else throw new Refusal('bad_request')
    try {
      const gameId = await ok<string>(admin.rpc('start_game', {
        p_set: set, p_mode: body.mode, p_user: me.id, p_guest_hash: null,
      }))
      return { gameId, guestKey: null }
    } catch (e) {
      if ((e as { code?: string }).code === '23505') throw new Refusal('already_played', 409)
      throw e
    }
  },

  async state(body, req) {
    return stateOf(await ownGame(body, req))
  },

  async clue(body, req) {
    const game = await ownGame(body, req)
    const state = await stateOf(game)
    if (!state.open || state.open.position !== body.position) throw new Refusal('already_guessed', 409)
    const used = state.open.clues.used
    if (used >= MAX_CLUES) throw new Refusal('bad_request')
    // Matching on the old count means a double tap spends one clue, not two.
    await ok(admin.from('rounds').update({ clues: used + 1 })
      .eq('game_id', game.id).eq('position', state.open.position).eq('clues', used).is('guessed_at', null))
    return stateOf(game)
  },

  async guess(body, req) {
    const guess = { lat: coordinate(body.lat, 90), lng: coordinate(body.lng, 180) }
    const game = await ownGame(body, req)
    const state = await stateOf(game)
    if (!state.open || state.open.position !== body.position) throw new Refusal('already_guessed', 409)
    if (state.open.imageId !== body.imageId) throw new Refusal('moved', 409)
    const where = await slot(game.set_id, state.open.position)
    const km = distanceKm(guess, where)
    const stored = await ok<boolean>(admin.rpc('record_guess', {
      p_game: game.id, p_position: state.open.position, p_location: where.id, p_clues: state.open.clues.used,
      p_lat: guess.lat, p_lng: guess.lng, p_distance: km, p_score: scoreGuess(km, state.open.clues.used),
    }))
    if (!stored) throw new Refusal('already_guessed', 409)
    return stateOf(game)
  },

  /** The player's viewer could not load the photo. */
  async broken(body, req) {
    const game = await ownGame(body, req)
    const state = await stateOf(game)
    if (!state.open || state.open.position !== body.position || state.open.imageId !== body.imageId) {
      return { swapped: true, state } // already replaced
    }
    const where = await slot(game.set_id, state.open.position)
    const verdict = await checkImage(where.image_id)
    const shared = game.mode !== 'practice' || !!game.sets.slug
    // One player's bad connection must not change a set that others play too, so a shared
    // set only changes when Mapillary itself says the photo is gone.
    if (verdict !== 'gone' && shared) return { swapped: false, state }
    const swapped = await ok<boolean>(admin.rpc('swap_slot', {
      p_set: game.set_id, p_position: state.open.position, p_old: where.id, p_mark_broken: verdict === 'gone',
    }))
    return { swapped, state: await stateOf(game) }
  },

  async daily(_body, req): Promise<DailyInfo> {
    const now = new Date()
    const day = utcDay(now)
    const me = await player(req)
    const set = await ok<{ id: string } | null>(admin.from('sets').select('id').eq('day', day).maybeSingle())
    const mine = set && me ? await myGame(set.id, me.id) : null
    const done = !!mine?.finished_at
    const rows = set ? await board(set.id, me?.id ?? null, done) : []
    let streak = { current: 0, best: 0 }
    if (me) {
      const played = await ok<{ sets: { day: string } }[]>(admin.from('games').select('sets!inner (day)')
        .eq('user_id', me.id).eq('mode', 'daily').not('finished_at', 'is', null))
      streak = streaks(played.map((p) => p.sets.day), day)
    }
    const { count } = set
      ? await admin.from('games').select('id', { count: 'exact', head: true }).eq('set_id', set.id).not('finished_at', 'is', null)
      : { count: 0 }
    return {
      day, nextAt: nextPostAt(now).toISOString(), board: rows, players: count ?? 0,
      you: {
        status: !me ? 'signed-out' : done ? 'done' : mine ? 'playing' : 'new',
        ...(mine && { gameId: mine.id }), ...(done && { total: mine!.total! }),
        streak: streak.current, best: streak.best,
      },
    }
  },

  async chain(body, req): Promise<ChainInfo> {
    const slug = slugOf(body.slug)
    const set = await ok<{ id: string; profiles: { display_name: string } | null } | null>(admin.from('sets')
      .select('id, profiles!sets_created_by_fkey (display_name)').eq('slug', slug).maybeSingle())
    if (!set) throw new Refusal('not_found', 404)
    const me = await player(req)
    const mine = me ? await myGame(set.id, me.id) : null
    const done = !!mine?.finished_at
    return {
      slug, from: set.profiles?.display_name ?? null, board: await board(set.id, me?.id ?? null, done),
      you: { status: !me ? 'signed-out' : done ? 'done' : mine ? 'playing' : 'new', ...(mine && { gameId: mine.id }) },
    }
  },

  /** Turns a finished practice set into a link. A guest's set moves to their new account first. */
  async share(body, req) {
    const me = await namedPlayer(req)
    const game = await ownGame(body, req)
    if (game.mode !== 'practice' || !game.finished_at) throw new Refusal('bad_request')
    if (!game.user_id) {
      await ok(admin.from('games').update({ user_id: me.id, guest_hash: null }).eq('id', game.id).is('user_id', null))
    }
    await ok(admin.from('sets').update({ slug: randomSlug(), created_by: me.id }).eq('id', game.set_id).is('slug', null))
    const set = await ok<{ slug: string }>(admin.from('sets').select('slug').eq('id', game.set_id).single())
    return { slug: set.slug }
  },
}

serve((body, req) => {
  const action = typeof body.action === 'string' && Object.hasOwn(actions, body.action) ? actions[body.action] : undefined
  if (!action) throw new Refusal('bad_request')
  return action(body, req)
})
