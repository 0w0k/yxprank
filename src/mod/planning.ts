import { MIN_OBSERVATIONS, type Match, type Scope } from './priority.ts'

type Peak = { level: number; round: number; count: number; total: number; scope: string }
type Exchange = { sum: number; total: number; scope: string }

// Crossings, not the number of people still playing, determine the most common round.
// A multi-level breakthrough contributes once to each level it crosses.
export function planRounds(pools: Scope[]) {
  const peaks: Record<number, Peak> = {}
  const exchanges: Record<number, Exchange> = {}
  for (const { games, label } of pools) {
    const bins = new Map<number, Map<number, number>>()
    const uses: Record<number, Exchange> = {}
    for (const game of games) {
      let level = 1
      game.rounds.forEach((row, i) => {
        const round = i + 1
        while (level < row[3] && level < 5) {
          level++
          const counts = bins.get(level) ?? new Map<number, number>()
          counts.set(round, (counts.get(round) ?? 0) + 1)
          bins.set(level, counts)
        }
        if (row[4] !== null) {
          const entry = (uses[round] ??= { sum: 0, total: 0, scope: label })
          entry.sum += row[4]
          entry.total++
        }
      })
    }
    for (const [level, counts] of bins) {
      if ((peaks[level]?.total ?? 0) >= MIN_OBSERVATIONS) continue
      const [round, count] = [...counts].sort(([a, n], [b, m]) => m - n || a - b)[0]!
      const total = [...counts.values()].reduce((sum, n) => sum + n, 0)
      peaks[level] = { level, round, count, total, scope: label }
    }
    for (const [round, entry] of Object.entries(uses)) {
      if ((exchanges[+round]?.total ?? 0) < MIN_OBSERVATIONS) exchanges[+round] = entry
    }
  }
  return { peaks, exchanges }
}

export function roundHints(match: Match, plan: ReturnType<typeof planRounds>) {
  const level = match.level ?? 0
  const peak = level > 0 && level < 5 ? plan.peaks[level + 1] : undefined
  const exchange = plan.exchanges[match.round]
  const target = exchange ? Math.round(exchange.sum / exchange.total) : undefined
  const used = match.exchangesUsed ?? 0
  const remaining =
    target === undefined ? undefined : Math.max(0, Math.min(target - used, match.exchangesLeft ?? target))
  return { peak, exchange, target, remaining, used }
}
