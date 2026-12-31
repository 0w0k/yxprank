type Counts = Record<number, number>
type Metric =
  | 'views'
  | 'wins'
  | 'life'
  | 'exp'
  | 'advanced'
  | 'strategies'
  | 'dao'
  | 'estimatedExchanges'
  | 'exchangeSamples'
  | 'handSamples'
  | 'handSize'
  | 'emptyHands'
type Category =
  | 'realms'
  | 'breakthroughs'
  | 'picks'
  | 'held'
  | 'gained'
  | 'strategies'
  | 'offers'
  | 'daoOffers'
  | 'dao'
  | 'cards'
  | 'hand'
  | 'handOnly'
  | 'nextEligible'
  | 'nextPlayed'
export type RoundStats = Record<Category, Counts> & { totals: Record<Metric, number> }
type Rounds = Record<number, RoundStats>
export type Timelines = Record<string, Record<number, Rounds>>

export function averageExchanges({ estimatedExchanges, exchangeSamples }: RoundStats['totals']) {
  return exchangeSamples ? estimatedExchanges / exchangeSamples : null
}

export function averageHand({
  handSize,
  handSamples,
}: Pick<RoundStats['totals'], 'handSize' | 'handSamples'>) {
  return handSamples ? handSize / handSamples : null
}

export function poolRounds(data: Timelines, hero: number, version: string) {
  const result: Rounds = {}
  const versions = version ? [data[version]!] : Object.values(data)
  for (const source of versions) {
    for (const [round, stats] of Object.entries(source[hero] ?? {})) {
      const row = result[Number(round)]
      if (!row) {
        result[Number(round)] = structuredClone(stats)
        continue
      }
      for (const [category, counts] of Object.entries(stats)) {
        const target = row[category as keyof RoundStats] as Record<string, number>
        for (const [key, value] of Object.entries(counts)) {
          target[key] = (target[key] ?? 0) + value
        }
      }
    }
  }
  return Object.entries(result).map(([round, stats]) => {
    const totals = stats.totals
    totals.advanced ??= 0
    totals.strategies ??= 0
    totals.dao ??= 0
    totals.estimatedExchanges ??= 0
    totals.exchangeSamples ??= 0
    totals.handSamples ??= 0
    totals.handSize ??= 0
    totals.emptyHands ??= 0
    return { round: Number(round), ...stats }
  })
}
