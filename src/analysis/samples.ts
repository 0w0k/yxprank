import { cardInfo } from '../replay.ts'
import type { Hero } from './model.ts'
import type { RoundStats } from './timeline.ts'

// Matches the anonymous records emitted by scripts/timeline.py.
type Round = [
  won: number,
  exp: number,
  life: number,
  level: number,
  exchanges: number | null,
  talents: number[],
  board: number[],
  picks: number[],
  hand: number[] | null,
]
export interface Sample {
  career: number
  strategies: [round: number, selected: number, offers: number[]][]
  dao: [round: number, card: number, offers: number[]][]
  talentChoices?: [round: number, realm: number, selected: number, offers: number[]][]
  rounds: Round[]
}
export type Samples = Record<string, Sample[]>
export interface Filters {
  career?: number
  strategy?: number
  strategies?: readonly number[]
}

export async function unpackSamples(encoded: string | ArrayBuffer): Promise<Samples> {
  const bytes = typeof encoded === 'string' ? Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0)) : encoded
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream).json()
}

export function chosen(game: Sample) {
  return new Set(game.strategies.filter(([, id, offers]) => offers.includes(id)).map(([, id]) => id))
}

export function filterGames(games: Sample[], { career, strategy, strategies }: Filters) {
  return games.filter(
    (game) =>
      (career === undefined || game.career === career) &&
      (strategy === undefined || chosen(game).has(strategy)) &&
      (!strategies?.length || includesAny(game, strategies)),
  )
}

function includesAny(game: Sample, ids: readonly number[]) {
  const picks = chosen(game)
  return ids.some((id) => picks.has(id))
}

function emptyRound(round: number): RoundStats & { round: number } {
  return {
    round,
    totals: {
      views: 0,
      wins: 0,
      life: 0,
      exp: 0,
      advanced: 0,
      strategies: 0,
      dao: 0,
      estimatedExchanges: 0,
      exchangeSamples: 0,
      handSamples: 0,
      handSize: 0,
      emptyHands: 0,
    },
    realms: {},
    breakthroughs: {},
    picks: {},
    held: {},
    gained: {},
    cards: {},
    hand: {},
    handOnly: {},
    nextEligible: {},
    nextPlayed: {},
    strategies: {},
    offers: {},
    dao: {},
    daoOffers: {},
  }
}

function increment(counts: Record<number, number>, id: number) {
  counts[id] = (counts[id] ?? 0) + 1
}

function recordHand(row: RoundStats, hand: number[] | null, played: Set<number>, next?: Round) {
  if (hand == null) return
  row.totals.handSamples++
  row.totals.handSize += hand.length
  if (!hand.length) row.totals.emptyHands++
  const reserved = new Set(hand.map((id) => cardInfo(id).base))
  for (const id of reserved) {
    increment(row.hand, id)
    if (played.has(id)) continue
    increment(row.handOnly, id)
    if (!next) continue
    increment(row.nextEligible, id)
    if (next[6].some((card) => cardInfo(card).base === id)) increment(row.nextPlayed, id)
  }
}

function recordItems(
  table: Hero['cards'],
  ids: number[],
  seen: Set<number>,
  won: number,
  last: boolean,
  copies: boolean,
) {
  const unique = new Set(ids)
  for (const id of unique) {
    const counts = (table[id] ??= [0, 0, 0, 0, 0])
    if (!seen.has(id)) counts[0]!++
    if (last) counts[1]!++
    counts[2]!++
    counts[3]! += won
    seen.add(id)
  }
  if (copies) for (const id of ids) table[id]![4]!++
  return unique
}

// Each matched game contributes its complete history, including rounds before the strategy pick.
export function summarize(games: Sample[]) {
  const stats: Hero = {
    samples: games.length,
    rounds: 0,
    wins: 0,
    placements: [games.length, 0, 0, 0, 0, 0, 0, 0],
    talents: {},
    cards: {},
    strategies: {},
  }
  const rounds: ReturnType<typeof emptyRound>[] = []
  for (const game of games) {
    const seenCards = new Set<number>(),
      seenTalents = new Set<number>()
    let previous = new Set<number>()
    let level = 1
    game.rounds.forEach(([won, exp, life, current, uses, talents, board, picks, hand], i) => {
      const row = (rounds[i] ??= emptyRound(i + 1))
      const t = row.totals
      stats.rounds++
      stats.wins += won
      t.views++
      t.wins += won
      t.exp += exp
      t.life += life
      if (uses !== null) {
        t.exchangeSamples++
        t.estimatedExchanges += uses
      }
      increment(row.realms, current)
      if (current > level) t.advanced++
      for (let next = level + 1; next <= current; next++) increment(row.breakthroughs, next)
      level = current
      for (const id of picks) increment(row.picks, id)
      const last = i === game.rounds.length - 1
      const held = recordItems(stats.talents, talents, seenTalents, won, last, false)
      for (const id of held) {
        increment(row.held, id)
        if (!previous.has(id)) increment(row.gained, id)
        if (last && !game.rounds[0]![5].includes(id)) stats.talents[id]![4]!++
      }
      previous = held
      const cards = board.map((id) => cardInfo(id).base)
      const played = recordItems(stats.cards, cards, seenCards, won, last, true)
      for (const id of played) increment(row.cards, id)
      recordHand(row, hand, played, game.rounds[i + 1])
    })
    for (const [round, id, offers] of game.dao) {
      const row = rounds[round - 1]!
      row.totals.dao++
      for (const option of offers) increment(row.daoOffers, option)
      if (offers.includes(id)) increment(row.dao, id)
    }
    const strategyRounds = new Set<number>()
    for (const [round, selected, offers] of game.strategies) {
      const row = rounds[round - 1]!
      if (!strategyRounds.has(round)) row.totals.strategies++
      strategyRounds.add(round)
      for (const id of offers) {
        increment(row.offers, id)
        const counts = (stats.strategies[id] ??= [0, 0, 0])
        counts[0]!++
        if (id === selected) {
          counts[1]!++
          increment(row.strategies, id)
        }
      }
    }
    for (const id of chosen(game)) stats.strategies[id]![2]!++
  }
  return { stats, rounds }
}

export type Summary = ReturnType<typeof summarize>
