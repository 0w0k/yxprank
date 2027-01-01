import assert from 'node:assert/strict'
import test from 'node:test'
import { filterGames, summarize, type Sample } from '../src/analysis/samples.ts'
import { planRounds, roundHints } from '../src/mod/planning.ts'
import { rankOptions, scoreCards, scopes, type Match } from '../src/mod/priority.ts'

const state: Match = {
  key: '1',
  hero: 1000001,
  round: 1,
  career: 0,
  strategies: [],
  panel: 'strategy',
  options: [10, 20, 30, 40],
}
const sample = (pick: number, offers: number[], career = 1): Sample => ({
  career,
  strategies: [[1, pick, offers]],
  dao: [[1, 3001, [27, 3001]]],
  talentChoices: [[1, 2, 45, [45, 2]]],
  rounds: [[1, 0, 100, 1, 0, [], [], [45], []]],
})
const repeated = (game: Sample, n = 10): Sample[] => Array(n).fill(game)
function rank(match: Match, games: Sample[], source = games) {
  return rankOptions(match, scopes(match, games, source))
}

test('rank current offers by rate, preserve ties and ignore missing offers', () => {
  const games = [
    sample(10, [10, 20]),
    sample(10, [10, 30]),
    sample(20, [10, 20]),
    sample(30, [10, 30]),
  ].flatMap((g) => repeated(g))
  const results = rank(state, games)
  assert.deepEqual(
    results.map((c) => c.star),
    [true, true, true, false],
  )
  assert.deepEqual(
    results.map((c) => c.rank),
    [1, 1, 1, 0],
  )
  const reroll = rank({ ...state, options: [40, 30] }, games)
  assert.deepEqual(
    reroll.map((c) => c.id),
    [30, 40],
  )
  assert.equal(
    rank(state, []).some((c) => c.star),
    false,
  )
  assert.equal(
    rank(state, repeated(sample(50, [50, 10]))).some((c) => c.star),
    false,
  )
})

test('conditional selection outranks raw count, and career uses all available games', () => {
  const games = [sample(10, [10]), sample(10, [10]), sample(20, [10, 20], 2)].flatMap((g) => repeated(g))
  assert.equal(rank(state, games)[0]?.id, 20)
  for (const [panel, id] of [
    ['career', 1],
    ['dao', 3001],
    ['talent', 45],
  ] as const) {
    const best = rank({ ...state, panel, options: [2, id] }, games)[0]!
    assert.equal(best.id, id)
    assert.equal(best.star, true)
  }
})

test('match any chosen strategy, require the career and count each game once', () => {
  const game = sample(10, [10, 20])
  game.strategies.push([4, 30, [30]], [6, 40, [41]])
  const first = sample(10, [10, 20])
  const second = sample(30, [30, 10])
  const source = [game, first, second, { ...game, career: 2 }]
  assert.deepEqual(filterGames(source, { career: 1, strategies: [10, 30] }), [game, first, second])
  assert.deepEqual(filterGames(source, { strategies: [20, 40] }), [])
  assert.deepEqual(filterGames(source, { strategies: [] }), source)
})

test('Dao score compares only co-offers of the free draw, while the percentage uses all offers', () => {
  const game = (pick: number, alt: number): Sample => ({
    ...sample(10, [10]),
    dao: [[1, pick, [27, alt, 50]]],
  })
  const games = [...repeated(game(20, 20), 8), game(27, 20), game(50, 20), ...repeated(game(27, 30), 20)]
  const rows = rank({ ...state, panel: 'dao', options: [27, 20, 30, 40] }, games)
  assert.deepEqual(
    rows.map((c) => [c.id, c.score, c.percent]),
    [
      [20, '4.50', '80.0%'],
      [27, '1.00', '70.0%'],
      [30, '0.05', '0.0%'],
      [40, '—', '—'],
    ],
  )
  assert.equal(rows[0]!.star, true)
  const stats = summarize(games).rounds[0]!
  assert.deepEqual(stats.daoOffers, { 27: 30, 20: 10, 30: 20, 50: 30 })
  assert.deepEqual(stats.dao, { 27: 21, 20: 8, 50: 1 })
})

test('use the narrowest supported scope for each option and keep true zero distinct from missing', () => {
  const match = { ...state, career: 1, strategies: [77] }
  const exact = repeated(sample(10, [10]))
  const source = [...exact, ...repeated(sample(20, [20])), ...repeated(sample(99, [30, 99], 2))]
  const rows = rank(match, exact, source)
  assert.deepEqual(
    rows.map((r) => [r.id, r.scope, r.percent]),
    [
      [10, '当前筛选', '100.0%'],
      [20, '同副职业', '100.0%'],
      [30, '同角色', '0.0%'],
      [40, '同角色', '—'],
    ],
  )
  assert.equal(
    rank({ ...match, round: 9 }, [], source).every((r) => !r.total),
    true,
  )
  const scarce = rank(match, [], [source[0]!])[0]!
  assert.ok(scarce.low && !scarce.star)
})

test('match breakthroughs by realm across rounds without leaking another realm', () => {
  const g = sample(10, [10])
  g.talentChoices!.push([9, 4, 2, [2, 45]])
  const rows = rank(
    { ...state, career: 1, round: 12, panel: 'talent', realm: 4, options: [2, 45] },
    [],
    repeated(g),
  )
  assert.deepEqual(
    rows.map((c) => [c.id, c.count, c.total]),
    [
      [2, 10, 10],
      [45, 0, 10],
    ],
  )
})

test('card score merges levels and copies, excludes missing hand data and respects the round', () => {
  const g = sample(10, [10]),
    h = sample(10, [10]),
    missing = sample(10, [10])
  g.rounds[0]![6] = [1000001, 1010001]
  g.rounds[0]![8] = [1000001, 2]
  h.rounds[0]![8] = [1010001, 1010001]
  missing.rounds[0]![6] = [1000001]
  missing.rounds[0]![8] = null
  const match = { ...state, cards: [1010001, 1010001, 2, 7] }
  const rows = scoreCards(match, scopes(match, [], [g, h, missing]))
  assert.deepEqual(
    rows.map((r) => [r.id, r.total, r.score]),
    [
      [1010001, 2, '50'],
      [2, 1, '0'],
      [7, 0, '—'],
    ],
  )
})

test('count the original skip and the Suan Ni offer without confusing their denominators', () => {
  const skip = sample(25, [31021, 25])
  skip.strategies.push([1, 25010, [25010, 25011]])
  const games = [...repeated(skip), ...repeated(sample(31021, [25, 31021]), 30)]
  const rows = rank({ ...state, options: [25, 31021] }, games)
  assert.deepEqual(
    rows.map((c) => [c.id, c.count, c.total]),
    [
      [31021, 30, 40],
      [25, 10, 40],
    ],
  )
  assert.equal(rows[1]!.percent, '25.0%')
})

test('use the most common first crossing for each of the four realms, including double breakthroughs', () => {
  const game = (levels: number[]): Sample => ({
    ...sample(1, [1]),
    rounds: levels.map((level) => [1, 3, 88, level, 0, [], [], [], []]),
  })
  const a = game([1, 1, 3, 4, 4, 5])
  const b = game([1, 2, 2, 4, 4, 4, 5])
  const games = [...repeated(a, 8), ...repeated(b, 4)]
  const plan = planRounds(scopes(state, [b], games))
  assert.deepEqual(
    Object.values(plan.peaks).map((p) => [p.round, p.count, p.total]),
    [
      [3, 8, 12],
      [3, 8, 12],
      [4, 12, 12],
      [6, 8, 12],
    ],
  )
  assert.equal(roundHints({ ...state, level: 1 }, plan).peak?.scope, '同角色')
  assert.equal(roundHints({ ...state, level: 3 }, plan).peak?.level, 4)
  assert.equal(roundHints({ ...state, level: 5 }, plan).peak, undefined)
  assert.equal(roundHints(state, plan).peak, undefined)
})

test('exchange guidance includes zero, skips unknown samples and respects remaining chances', () => {
  const games = [0, 4, 4, null].map((uses) => {
    const game = sample(10, [10])
    game.rounds[0]![4] = uses
    return game
  })
  const plan = planRounds(scopes(state, games, games))
  const hints = roundHints({ ...state, exchangesUsed: 1, exchangesLeft: 1 }, plan)
  assert.equal(hints.target, 3)
  assert.equal(hints.remaining, 1)
  assert.equal(roundHints({ ...state, exchangesUsed: 5 }, plan).remaining, 0)
  assert.equal(roundHints({ ...state, round: 2 }, plan).target, undefined)
})

test('flag the weakest card, protect commonly reserved hands and ignore unknown or thin evidence', () => {
  const game = sample(10, [10])
  game.rounds = [
    [1, 0, 100, 1, 0, [], [1000001], [], [1000002, 1000003, 1010003]],
    [1, 0, 100, 1, 1, [], [1010003], [], []],
  ]
  const match = { ...state, hand: [1000002, 1000003, 12345], cards: [1000001, 1000002, 1000003] }
  const games = repeated(game)
  const pools = scopes(match, games, games)
  const rows = scoreCards(match, pools)
  assert.deepEqual(
    rows.map((c) => [c.id, c.swap, c.keep]),
    [
      [1000001, false, false],
      [1000002, true, false],
      [1000003, false, true],
      [12345, false, false],
    ],
  )
  assert.equal(rows[2]!.held?.count, 10)
  assert.equal(
    scoreCards({ ...match, exchangesLeft: 0 }, pools).some((c) => c.swap),
    false,
  )
  assert.equal(
    scoreCards(match, scopes(match, [game], [game])).some((c) => c.swap || c.keep),
    false,
  )
  assert.equal(scoreCards({ ...state, cards: [1000001] }, pools)[0]!.swap, false)
})

test('highlight at most two families for the hand, and flag a unique minimum even with strong retention', () => {
  const game = sample(10, [10])
  game.rounds = [
    [1, 0, 100, 1, 0, [], [1000001, 1000002, 1000003], [], [1000004]],
    [1, 0, 100, 1, 0, [], [1000004], [], []],
  ]
  const match = { ...state, hand: [1000001, 1010001, 1000002, 1000003, 1000004], exchangesLeft: 2 }
  const games = repeated(game)
  const rows = scoreCards(match, scopes(match, games, games))
  assert.equal(new Set(rows.filter((c) => c.keep).map((c) => c.base)).size, 2)
  assert.deepEqual(
    rows.filter((c) => c.swap).map((c) => c.id),
    [1000004],
  )
  assert.ok(!rows.some((c) => c.keep && c.swap))
})

test('score a card against all earlier owners reaching this round, including discarded cards', () => {
  const game = (played: number[], hand: number[] | null, level=5): Sample => ({
    ...sample(10, [10]),
    rounds: [
      [1, 0, 100, 1, 1, [], [1010001], [], [1000001, 1000001]],
      [1, 0, 100, level, 0, [], played, [], hand],
      [1, 0, 100, level, 0, [], [1000004], [], []],
    ],
  })
  const games = [
    ...repeated(game([1000002], []), 8),
    game([1020001], [1000002]), game([1000001], [1000002]),
    game([1000001], null), ...repeated(game([1000001], [], 4), 10),
    sample(1000001, [1000001]),
  ]
  const match = { ...state, round: 2, level: 5, cards: [1000001, 1000002, 1000004] }
  const pools = scopes(match, games, games)
  const rows = scoreCards(match, pools)
  assert.deepEqual(rows.map(c => [c.count, c.owned, c.total, c.score]), [
    [2, 2, 10, '20'], [8, 10, 10, '80'], [0, 0, 0, '—'],
  ])
  assert.ok(rows[0]!.swap)
  assert.equal(scoreCards({ ...match, level: 4 }, pools)[0]!.score, '100')
  assert.equal(scoreCards({ ...match, level: 3 }, pools)[0]!.score, '60')
  assert.equal(scoreCards({ ...match, round: 1, level: 1 }, pools)[0]!.score, '100')
})

test('do not recommend keeping a rare survivor solely because it stayed in every remaining hand', () => {
  const game = (kept: boolean): Sample => ({
    ...sample(10, [10]),
    rounds: [
      [1, 0, 100, 1, 1, [], [], [], [1000001]],
      [1, 0, 100, 2, 1, [], [], [], kept ? [1010001] : []],
      [1, 0, 100, 2, 1, [], [], [], kept ? [1020001] : []],
    ],
  })
  const games = [...repeated(game(true)), ...repeated(game(false),90)]
  const match = { ...state, round: 2, level: 2, hand: [1000001] }
  const row = scoreCards(match, scopes(match, games, games))[0]!
  assert.equal(row.held?.count, 10)
  assert.equal(row.owned, 10)
  assert.equal(row.total, 100)
  assert.equal(row.keepRate, .1)
  assert.equal(row.keep, false)
})
