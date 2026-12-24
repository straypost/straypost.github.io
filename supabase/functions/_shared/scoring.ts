export const MAX_ROUND = 1000
export const DECAY_KM = 1800
export const BULLSEYE_KM = 0.1
export const CLUE_COST = 0.2
export const MAX_CLUES = 2
export const ROUNDS = 5
const EARTH_RADIUS_KM = 6371.0088

export interface Point { lat: number; lng: number }

/** Great-circle distance on a sphere of mean Earth radius. */
export function distanceKm(a: Point, b: Point): number {
  const rad = Math.PI / 180
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** Each clue removes 20% of the round's full score, so two clues leave 60%. */
export function scoreGuess(km: number, clues: number): number {
  const base = km <= BULLSEYE_KM ? MAX_ROUND : MAX_ROUND * Math.exp(-km / DECAY_KM)
  // Tenths keep the multiplier exact: 1 - 2 * 0.2 is not 0.6 in floating point.
  return Math.round((base * (10 - clues * CLUE_COST * 10)) / 10)
}
