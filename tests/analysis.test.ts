import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import type { Hero } from '../src/analysis/model.ts'
import { averageExchanges, poolRounds, type Timelines } from '../src/analysis/timeline.ts'

interface Patch {
  heroes: Record<string, Hero>
  modes: Record<number, number>
  audit: Record<string, number>
}

const {
  versions,
  seasonMec,
  threshold,
  battleRank,
  gameMode,
}: { versions: Record<string, Patch>; seasonMec: number; threshold: number; battleRank: number; gameMode: number } = JSON.parse(
  readFileSync('data/analysis.json', 'utf8'),
)

test('verified winners reconcile across the full season', () => {
  assert.ok(Object.keys(versions).length > 0)
  assert.ok(Object.keys(versions).every((v) => v >= '001.0008.0002'), 'preseason excluded')
  assert.deepEqual([seasonMec, threshold, battleRank, gameMode], [10, 4500, 0, 3])
  let views = 0
  let rounds = 0
  let games = 0
  for (const patch of Object.values(versions)) {
    const { heroes, audit } = patch
    const valid = Object.values(heroes).reduce((n, h) => n + h.samples, 0)
    const excluded = ['empty', 'identity', 'duplicates', 'conflict'].reduce((n, k) => n + (audit[k] ?? 0), 0)
    assert.equal(valid + excluded, audit.passing ?? 0)
    assert.deepEqual(patch.modes, { 3: valid })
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
  assert.equal(games, views)
  assert.ok(rounds > views && views > 0)
})

test('Jian Kuang Liu Zhuan is counted once per offer, matching final selections', () => {
  const fixture = versions['001.0008.0011']
  if (fixture) assert.deepEqual(fixture.heroes[1000001]!.strategies[31001], [139, 83, 83])
})

test('exchange means pool eligible views across patches, including zero uses', () => {
  const patch = (estimatedExchanges: number, exchangeSamples: number) => ({
    1: {
      1: {
        totals: {
          views: 4,
          wins: 0,
          exp: 0,
          life: 0,
          advanced: 0,
          strategies: 0,
          dao: 0,
          estimatedExchanges,
          exchangeSamples,
          handSamples: 0,
          handSize: 0,
          emptyHands: 0,
        },
        realms: {},
        breakthroughs: {},
        picks: {},
        held: {},
        gained: {},
        strategies: {},
        offers: {},
        dao: {},
        daoOffers: {},
        cards: {},
        hand: {},
        handOnly: {},
        nextEligible: {},
        nextPlayed: {},
      },
    },
  })
  const data = { a: patch(6, 1), b: patch(0, 3), c: patch(0, 0) }
  const mean = (version: string) => averageExchanges(poolRounds(data, 1, version)[0]!.totals)
  assert.equal(mean('a'), 6)
  assert.equal(mean('b'), 0)
  assert.equal(mean('c'), null)
  assert.equal(mean(''), 1.5)
})

test('rounds reconcile with every character and version, including late rounds', () => {
  const { versions: timelines }: { versions: Timelines } = JSON.parse(
    readFileSync('data/timeline.json', 'utf8'),
  )
  let decisions = 0
  let exchanges = 0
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
        assert.ok(totals.strategies <= totals.views)
        decisions += totals.strategies
        assert.ok(totals.exchangeSamples >= 0 && totals.exchangeSamples <= totals.views)
        assert.ok(totals.estimatedExchanges >= 0)
        exchanges += totals.estimatedExchanges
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
  assert.ok(decisions > 0)
  assert.ok(exchanges > 0)
  const pooled = poolRounds(timelines, 2000005, '')
  const samples = Object.values(versions).reduce((n, v) => n + (v.heroes[2000005]?.samples ?? 0), 0)
  assert.equal(pooled[0]?.totals.views ?? 0, samples)
})
