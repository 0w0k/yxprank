import assert from 'node:assert/strict'
import test from 'node:test'
import { handSummary } from '../src/analysis/hands.ts'
import { averageHand } from '../src/analysis/timeline.ts'
import { summarize, type Sample } from '../src/analysis/samples.ts'

test('hand mean includes empty hands and duplicates, excluding absent snapshots', () => {
  const game = (hand: number[] | null): Sample => ({
    career: 1,
    strategies: [],
    dao: [],
    rounds: [[1, 1, 100, 1, 0, [], [0], [], hand]],
  })
  const { rounds } = summarize([game([1000001, 1010001, -1]), game([]), game(null)])
  const summary = handSummary(rounds)
  assert.equal(summary.handSamples, 2)
  assert.equal(summary.emptyHands, 1)
  assert.equal(averageHand(summary), 1.5)
  assert.equal(averageHand(handSummary(summarize([game(null)]).rounds)), null)
  assert.deepEqual(rounds[0]!.hand, { '1000001': 1, '-1': 1 })
})

test('reserve-to-board transitions require a later round and no current copy in play', () => {
  const game: Sample = {
    career: 1,
    strategies: [],
    dao: [],
    rounds: [
      [1, 1, 100, 1, 0, [], [2], [], [1000001, 1010001, 2, 3]],
      [1, 1, 100, 1, 0, [], [1020001, 1020001, 2], [], []],
      [1, 1, 100, 1, 0, [], [0], [], [1000001]],
    ],
  }
  const { rounds } = summarize([game])
  const { cards } = handSummary(rounds)
  assert.deepEqual(
    cards.find((c) => c.id === 1000001),
    { id: 1000001, held: 2, reserved: 2, played: 1, eligible: 1, next: 1 },
  )
  assert.deepEqual(
    cards.find((c) => c.id === 2),
    { id: 2, held: 1, reserved: 0, played: 2, eligible: 0, next: 0 },
  )
  assert.deepEqual(
    cards.find((c) => c.id === 3),
    { id: 3, held: 1, reserved: 1, played: 0, eligible: 1, next: 0 },
  )
  assert.equal(averageHand(handSummary(rounds)), 5 / 3)
})
