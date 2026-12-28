import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import type { Hero } from '../src/analysis/model.ts'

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
  assert.deepEqual({ games, views, rounds }, { games: 48615, views: 166425, rounds: 2704980 })
})

test('Jian Kuang Liu Zhuan is counted once per offer, matching final selections', () => {
  assert.deepEqual(
    Object.values(versions).map((v) => v.heroes[1000001]!.strategies[31001]),
    [
      [319, 67, 67],
      [390, 193, 193],
      [10, 5, 5],
    ],
  )
})
