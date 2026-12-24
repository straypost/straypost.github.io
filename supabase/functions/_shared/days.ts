const DAY_MS = 86_400_000

/** The Daily Post date, YYYY-MM-DD. It changes at 00:00 UTC. */
export const utcDay = (at: Date): string => at.toISOString().slice(0, 10)

export const nextPostAt = (at: Date): Date =>
  new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate() + 1))

/**
 * Streaks from the days a player finished Daily Post. The current streak survives
 * until a whole UTC day has been missed, so yesterday still counts today.
 */
export function streaks(days: string[], today: string): { current: number; best: number } {
  const nums = [...new Set(days)].map((d) => Date.parse(`${d}T00:00:00Z`) / DAY_MS).sort((a, b) => a - b)
  let run = 0
  let best = 0
  nums.forEach((n, i) => {
    run = i > 0 && n - nums[i - 1]! === 1 ? run + 1 : 1
    best = Math.max(best, run)
  })
  const last = nums.at(-1)
  const now = Date.parse(`${today}T00:00:00Z`) / DAY_MS
  return { current: last !== undefined && now - last <= 1 ? run : 0, best }
}
