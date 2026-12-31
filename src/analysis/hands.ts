import type { RoundStats } from './timeline.ts'

export interface HandCard {
  id: number
  held: number
  reserved: number
  played: number
  eligible: number
  next: number
}

// Pool observed rounds before division. A final-round reserve has no next-board observation.
export function handSummary(rounds: RoundStats[]) {
  let handSize = 0,
    handSamples = 0,
    emptyHands = 0,
    views = 0
  const byCard = new Map<number, HandCard>()
  for (const row of rounds) {
    handSize += row.totals.handSize
    handSamples += row.totals.handSamples
    emptyHands += row.totals.emptyHands
    views += row.totals.views
    for (const key of Object.keys(row.hand)) {
      const id = Number(key)
      const card = byCard.get(id) ?? { id, held: 0, reserved: 0, played: 0, eligible: 0, next: 0 }
      card.held += row.hand[id]!
      card.reserved += row.handOnly[id] ?? 0
      card.eligible += row.nextEligible[id] ?? 0
      card.next += row.nextPlayed[id] ?? 0
      byCard.set(id, card)
    }
  }
  // Count appearances on the board even in rounds where this card was never in hand.
  for (const card of byCard.values()) {
    for (const row of rounds) card.played += row.cards[card.id] ?? 0
  }
  return { handSize, handSamples, emptyHands, views, cards: [...byCard.values()] }
}
