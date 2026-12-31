import { readFileSync, readdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import { groupBoards } from '../src/analysis/boards.ts'
import { filterGames, summarize, unpackSamples, type Sample } from '../src/analysis/samples.ts'
import { poolRounds, type Timelines } from '../src/analysis/timeline.ts'

test('keep order, ordinary attacks, duplicates and losses when grouping complete boards', () => {
  const game = (won: number, ...cards: number[]): Sample => ({
    career: 0,
    strategies: [],
    dao: [],
    rounds: [[won, 1, 100, 1, 0, [], cards, [], []]],
  })
  const data = [
    game(0, 1000001, 0, 1000001),
    game(1, 1010001, 0, 1000001),
    game(1, 0, 1000001, 1000001),
    game(0, 1000001, 0, 1000001),
  ]
  assert.equal(groupBoards(data, 1, true).length, 3)
  assert.deepEqual(groupBoards(data, 1, false)[0], { cards: [1000001, 0, 1000001], count: 3, wins: 1 })
  assert.deepEqual(groupBoards(data, 1, false, true), [{ cards: [0, 1000001, 1000001], count: 4, wins: 2 }])
  assert.deepEqual(groupBoards(data, 2, true), [])
})

test('each winning perspective has exactly one board per recorded round, including losses', async () => {
  const payloads = readdirSync('data/samples').filter(name => name.endsWith('.bin'))
  const { versions }: { versions: Timelines } = JSON.parse(readFileSync('data/timeline.json', 'utf8'))
  assert.equal(
    payloads.length,
    new Set(Object.values(versions).flatMap((v) => Object.keys(v))).size,
  )
  const report = JSON.parse(readFileSync('data/analysis.json', 'utf8'))
  let total = 0
  for (const file of payloads) {
    const hero = file.slice(0, -4)
    const samples = await unpackSamples(readFileSync('data/samples/' + file).buffer as ArrayBuffer)
    for (const [version, stats] of Object.entries(versions)) {
      const games = samples[version] ?? []
      if (!games.length) {
        assert.ok(!stats[Number(hero)])
        continue
      }
      const summary = summarize(games)
      const expected = report.versions[version].heroes[hero]
      for (const name of ['samples', 'rounds', 'wins', 'talents', 'cards', 'strategies'] as const) {
        assert.deepEqual(summary.stats[name], expected[name], [hero, version, name].join('/'))
      }
      assert.deepEqual(summary.rounds, poolRounds(versions, Number(hero), version))
      for (const [round, row] of Object.entries(stats[Number(hero)] ?? {})) {
        const groups = groupBoards(games, Number(round), false)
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
  const expected = Object.values(
    report.versions as Record<string, { heroes: Record<string, { rounds: number }> }>,
  )
    .flatMap((v) => Object.values(v.heroes))
    .reduce((sum, h) => sum + h.rounds, 0)
  assert.equal(total, expected)
})

test('count Suan Ni skip and follow-up offers separately but the round only once', () => {
  const game: Sample = {
    career: 4,
    strategies: [[1, 24, [24, 31021]], [1, 24001, [24001, 24002]]],
    dao: [],
    rounds: [[1, 0, 100, 1, 0, [], [0], [], []]],
  }
  const { stats, rounds } = summarize([game])
  assert.deepEqual(stats.strategies[24], [1, 1, 1])
  assert.deepEqual(stats.strategies[31021], [1, 0, 0])
  assert.equal(rounds[0]!.totals.strategies, 1)
  assert.deepEqual(rounds[0]!.strategies, { 24: 1, 24001: 1 })
})

test('career and strategy intersect at game level and retain earlier rounds', () => {
  const game: Sample = {
    career: 0,
    strategies: [
      [2, 11, [11, 12]],
      [3, 11, [11, 13]],
    ],
    dao: [],
    rounds: [
      [0, 1, 98, 1, 0, [3], [0], [], []],
      [1, 2, 98, 1, 1, [3], [0], [], [1010001]],
      [1, 5, 98, 2, 2, [3, 4], [1000001], [4], []],
    ],
  }
  const input = [game, { ...game, career: 1 }, { ...game, strategies: [] }]
  const matches = filterGames(input, { career: 0, strategy: 11 })
  assert.deepEqual(matches, [game])
  assert.equal(filterGames(input, { strategy: 12 }).length, 0)
  const { stats, rounds } = summarize(matches)
  assert.deepEqual(stats.strategies[11], [2, 2, 1])
  assert.equal(rounds[0]!.totals.views, 1)
  assert.equal(rounds[0]!.totals.wins, 0)
  assert.equal(rounds[2]!.totals.advanced, 1)
  assert.equal(rounds[1]!.nextPlayed[1000001], 1)
})
