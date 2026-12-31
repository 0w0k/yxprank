import { cardInfo } from '../replay.ts'

import type { Sample } from './samples.ts'

export interface Lineup {
  cards: number[]
  count: number
  wins: number
}

export function groupBoards(games: Sample[], round: number, exact: boolean, ignoreOrder = false) {
  const groups = new Map<string, Lineup>()
  for (const game of games) {
    const state = game.rounds[round - 1]
    if (!state) continue
    const cards = state[6].map((id) => (exact ? id : cardInfo(id).base))
    if (ignoreOrder) cards.sort((a, b) => a - b)
    const key = cards.join(',')
    const row = groups.get(key) ?? { cards, count: 0, wins: 0 }
    row.count++
    row.wins += state[0]
    groups.set(key, row)
  }
  return Array.from(groups.values()).sort((a, b) => b.count - a.count || b.wins - a.wins)
}
