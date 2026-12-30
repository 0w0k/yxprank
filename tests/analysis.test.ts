import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import type { Hero } from '../src/analysis/model.ts'
import { poolRounds, type Timelines } from '../src/analysis/timeline.ts'

interface Patch {
  heroes: Record<string, Hero>
  audit: Record<string, number>
}

const { versions }: { versions: Record<string, Patch> } = JSON.parse(
  readFileSync('data/analysis.json', 'utf8'),
)

test('verified main views reconcile with the three version audits', () => {
  assert.deepEqual(Object.keys(versions), ['001.0008.0010', '001.0008.0011', '001.0008.0012'])
  let views = 0
  let rounds = 0
  let games = 0
  for (const patch of Object.values(versions)) {
    const { heroes, audit } = patch
    assert.equal(Object.keys(heroes).length, 24)
    const valid = Object.values(heroes).reduce((n, h) => n + h.samples, 0)
    const excluded = ['empty', 'identity', 'duplicates', 'conflict'].reduce((n, k) => n + (audit[k] ?? 0), 0)
    assert.equal(valid + excluded, audit.passing)
    games += audit.games!
    views += valid
    for (const hero of Object.values(heroes)) {
      rounds += hero.rounds
      assert.equal(hero.placements[0], hero.samples)
      assert.equal(
        hero.samples,
        hero.placements.reduce((a, b) => a + b),
      )
      for (const row of Object.values(hero.strategies)) {
        assert.ok(row[0]! >= row[1]! && row[1]! >= row[2]! && row[2]! <= hero.samples)
      }
      for (const table of [hero.talents, hero.cards]) {
        for (const row of Object.values(table)) {
          assert.ok(row[0]! <= hero.samples && row[1]! <= row[0]!)
          assert.ok(row[3]! <= row[2]! && row[2]! <= hero.rounds)
        }
      }
    }
  }
  assert.deepEqual({ games, views, rounds }, { games: 35190, views: 35190, rounds: 653881 })
})

test('Jian Kuang Liu Zhuan is counted once per offer, matching final selections', () => {
  assert.deepEqual(
    Object.values(versions).map((v) => v.heroes[1000001]!.strategies[31001]),
    [
      [78, 9, 9],
      [128, 84, 84],
      [10, 5, 5],
    ],
  )
})

test('rounds reconcile with every character and version, including late rounds', () => {
  const { versions: timelines }: { versions: Timelines } = JSON.parse(
    readFileSync('data/timeline.json', 'utf8'),
  )
  let decisions = 0
  for (const [version, patch] of Object.entries(versions)) {
    for (const [hero, stats] of Object.entries(patch.heroes)) {
      const rows = poolRounds(timelines, Number(hero), version)
      assert.equal(rows[0]!.totals.views, stats.samples)
      assert.equal(
        rows.reduce((n, r) => n + r.totals.views, 0),
        stats.rounds,
      )
      assert.equal(
        rows.reduce((n, r) => n + r.totals.wins, 0),
        stats.wins,
      )
      rows.forEach(({ round, totals }, i) => {
        assert.equal(round, i + 1)
        assert.ok(totals.views <= (rows[i - 1]?.totals.views ?? stats.samples))
        decisions += totals.strategies
      })
      for (const [key, ranks, index] of [
        ['held', stats.talents, 2],
        ['cards', stats.cards, 2],
        ['offers', stats.strategies, 0],
        ['strategies', stats.strategies, 1],
      ] as const) {
        for (const [id, rank] of Object.entries(ranks)) {
          assert.equal(
            rows.reduce((n, r) => n + (r[key][Number(id)] ?? 0), 0),
            rank[index],
          )
        }
      }
    }
  }
  assert.equal(decisions, 105380)
  const pooled = poolRounds(timelines, 2000005, '')
  assert.equal(pooled[0]!.totals.views, 3597)
  assert.equal(pooled[3]!.totals.dao, 3592)
  assert.equal(pooled.at(-1)!.round, 25)
})
