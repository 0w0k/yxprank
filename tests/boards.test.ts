import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import { groupBoards, unpackBoards } from '../src/analysis/boards.ts'
import type { Timelines } from '../src/analysis/timeline.ts'

test('keep order, ordinary attacks, duplicates and losses when grouping complete boards', () => {
  const data = {
    one: {
      1: [
        [0, 1000001, 0, 1000001],
        [1, 1010001, 0, 1000001],
        [1, 0, 1000001, 1000001],
      ],
    },
    two: { 1: [[0, 1000001, 0, 1000001]], 2: [[0, 0]] },
  }
  assert.equal(groupBoards(data, 'one', 1, true).length, 3)
  assert.deepEqual(groupBoards(data, '', 1, false)[0], { cards: [1000001, 0, 1000001], count: 3, wins: 1 })
  assert.deepEqual(groupBoards(data, '', 1, false, true), [
    { cards: [0, 1000001, 1000001], count: 4, wins: 2 },
  ])
  assert.deepEqual(groupBoards(data, '', 2, true), [{ cards: [0], count: 1, wins: 0 }])
})

test('each winning perspective has exactly one board per recorded round, including losses', async () => {
  const payloads: Record<string, string> = JSON.parse(readFileSync('data/boards.json', 'utf8'))
  const { versions }: { versions: Timelines } = JSON.parse(readFileSync('data/timeline.json', 'utf8'))
  assert.equal(
    Object.keys(payloads).length,
    new Set(Object.values(versions).flatMap((v) => Object.keys(v))).size,
  )
  let total = 0
  for (const [hero, packed] of Object.entries(payloads)) {
    const boards = await unpackBoards(packed)
    for (const [version, stats] of Object.entries(versions)) {
      for (const [round, row] of Object.entries(stats[Number(hero)] ?? {})) {
        const groups = groupBoards(boards, version, Number(round), false)
        assert.equal(
          groups.reduce((n, g) => n + g.count, 0),
          row.totals.views,
        )
        assert.equal(
          groups.reduce((n, g) => n + g.wins, 0),
          row.totals.wins,
        )
        const cards: Record<number, number> = {}
        for (const group of groups) {
          total += group.count
          for (const id of new Set(group.cards)) cards[id] = (cards[id] ?? 0) + group.count
        }
        assert.deepEqual(cards, row.cards)
      }
    }
  }
  const report = JSON.parse(readFileSync('data/analysis.json', 'utf8'))
  const expected = Object.values(
    report.versions as Record<string, { heroes: Record<string, { rounds: number }> }>,
  )
    .flatMap((v) => Object.values(v.heroes))
    .reduce((sum, h) => sum + h.rounds, 0)
  assert.equal(total, expected)
})
