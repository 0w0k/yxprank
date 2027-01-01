import { cardInfo } from '../replay.ts'
import type { Sample } from '../analysis/samples.ts'

export type Panel = 'strategy' | 'talent' | 'dao' | 'career' | ''
export interface Match {
  key: string
  hero: number
  round: number
  career: number
  strategies: number[]
  panel: Panel
  options: number[]
  realm?: number
  cards?: number[]
  hand?: number[]
  level?: number
  exchangesLeft?: number
  exchangesUsed?: number
}

const FREE_DRAW = 27
export const MIN_OBSERVATIONS = 10
export type Scope = { games: Sample[]; label: string }
type Evidence = { count: number; total: number; draw: number; scope: string }

// All scopes are restricted to the current hero. Keep the filtered games for the timeline.
export function scopes(match: Match, exact: Sample[], source: Sample[]): Scope[] {
  const result = [{ games: exact, label: '当前筛选' }]
  if (match.career && match.panel !== 'career' && match.strategies.length) {
    const games = source.filter((g) => g.career === match.career)
    if (games.length > exact.length) result.push({ games, label: '同副职业' })
  }
  if (source.length > result.at(-1)!.games.length) result.push({ games: source, label: '同角色' })
  return result
}

function evidence(
  ids: number[],
  pools: Scope[],
  collect: (game: Sample, record: Record<number, Evidence>) => void,
) {
  const result: Record<number, Evidence> = {}
  if (!ids.length) return result
  for (const { games, label } of pools) {
    const counts: Record<number, Evidence> = {}
    for (const id of ids) counts[id] = { count: 0, total: 0, draw: 0, scope: label }
    for (const game of games) collect(game, counts)
    for (const id of ids) {
      if ((result[id]?.total ?? 0) < MIN_OBSERVATIONS) result[id] = counts[id]!
    }
    if (ids.every((id) => result[id]!.total >= MIN_OBSERVATIONS)) break
  }
  return result
}

function offer(counts: Record<number, Evidence>, selected: number, options: number[], compareDraw = false) {
  for (const id of options) {
    const item = counts[id]
    if (!item) continue
    item.total++
    if (id === selected) item.count++
    if (compareDraw && selected === FREE_DRAW) item.draw++
  }
}

export function rankOptions(match: Match, pools: Scope[]) {
  const ids = [...new Set(match.options)]
  const counts = evidence(ids, pools, (game, record) => {
    switch (match.panel) {
      case 'career':
        offer(record, game.career, ids)
        break
      case 'strategy':
        for (const [round, selected, options] of game.strategies)
          if (round === match.round) offer(record, selected, options)
        break
      case 'dao':
        for (const [round, selected, options] of game.dao)
          if (round === match.round && options.includes(FREE_DRAW)) offer(record, selected, options, true)
        break
      case 'talent':
        // A breakthrough may happen on different rounds. Each selection belongs to its realm.
        for (const [, realm, selected, options] of game.talentChoices ?? [])
          if (!match.realm || realm === match.realm) offer(record, selected, options)
        break
    }
  })
  const items = ids.map((id) => {
    const { count, total, draw, scope } = counts[id]!
    const rate = total ? count / total : -1
    const score = !total ? -1 : match.panel === 'dao' ? (count + 1) / (draw + 1) : rate * 100
    return { id, count, total, rate, score, scope, rank: 0 }
  })
  items.sort((a, b) => b.score - a.score || b.total - a.total)
  items.forEach((item, i) => {
    if (item.score < 0) return
    const prev = items[i - 1]
    item.rank = prev && item.score === prev.score ? prev.rank : i + 1
  })
  return items.map(({ id, count, total, rate, score, rank, scope }) => ({
    id,
    count,
    total,
    rank,
    scope,
    star: rank === 1 && count > 0 && total >= MIN_OBSERVATIONS,
    low: total > 0 && total < MIN_OBSERVATIONS,
    score: score < 0 ? '—' : score.toFixed(match.panel === 'dao' ? 2 : 1),
    percent: rate < 0 ? '—' : rate > 0 && rate < 0.001 ? '<0.1%' : (rate * 100).toFixed(1) + '%',
  }))
}

type CardStats = { count: number; owned: number; total: number; reserved: number; retained: number }
type CardTable = Map<number, CardStats>
type RoundCards = { round: number; level: number; all: CardTable; sameLevel: CardTable }
const roundCache = new WeakMap<Sample[], RoundCards>()

function families(cards: number[]) {
  return new Set(cards.map((id) => cardInfo(id).base))
}

// The sample array is immutable across rerolls. Cache only its current round.
function roundCards(games: Sample[], round: number, level: number) {
  const cached = roundCache.get(games)
  if (cached?.round === round && cached.level === level) return cached
  const result: RoundCards = { round, level, all: new Map(), sameLevel: new Map() }
  for (const game of games) {
    const turn = game.rounds[round - 1]
    if (!turn?.[8]) continue
    const played = families(turn[6])
    const hand = families(turn[8])
    const seen = new Set<number>()
    // Include discarded cards, but never look ahead to infer ownership.
    for (let i = 0; i < round; i++) {
      const row = game.rounds[i]!
      for (const card of row[6]) seen.add(cardInfo(card).base)
      for (const card of row[8] ?? []) seen.add(cardInfo(card).base)
    }
    const next = game.rounds[round]
    const following = next?.[8] ? families([...next[6], ...next[8]]) : undefined
    const tables = level && turn[3] === level ? [result.sameLevel, result.all] : [result.all]
    for (const id of seen) {
      const deployed = played.has(id)
      const owned = deployed || hand.has(id)
      for (const table of tables) {
        let stats = table.get(id)
        if (!stats) {
          stats = { count: 0, owned: 0, total: 0, reserved: 0, retained: 0 }
          table.set(id, stats)
        }
        stats.total++
        if (owned) stats.owned++
        if (deployed) stats.count++
        if (owned && !deployed && following) {
          stats.reserved++
          if (following.has(id)) stats.retained++
        }
      }
    }
  }
  roundCache.set(games, result)
  return result
}

function cardEvidence(match: Match, pools: Scope[], base: number) {
  const level = match.level ?? 0
  let best = { count: 0, owned: 0, total: 0, reserved: 0, retained: 0, scope: '' }
  for (const same of level ? [true, false] : [false]) {
    for (const pool of pools) {
      const tables = roundCards(pool.games, match.round, level)
      const row = (same ? tables.sameLevel : tables.all).get(base)
      if (!row || row.total <= best.total) continue
      const scope = pool.label + (same ? ' · 同境界' : ' · 各境界')
      best = { ...row, scope }
      if (best.total >= MIN_OBSERVATIONS) return best
    }
  }
  return best
}

export function scoreCards(match: Match, pools: Scope[]) {
  const hand = new Set(match.hand)
  const cards = [...new Set([...(match.cards ?? []), ...hand])]
  const rows = cards.map((id) => {
    const base = cardInfo(id).base
    const { count, owned, total, scope, reserved, retained } = cardEvidence(match, pools, base)
    const score = total ? String(Math.round((100 * count) / total)) : '—'
    const held = hand.has(id) ? { count: retained, total: reserved, scope } : undefined
    const reliable = total >= MIN_OBSERVATIONS
    // A high retention rate among the few survivors must not dominate keep advice.
    const reserveRate = reserved >= MIN_OBSERVATIONS ? (owned / total) * (retained / reserved) : 0
    const keepRate = hand.has(id) && reliable ? Math.max(reserveRate, count / total) : 0
    return {
      id,
      base,
      count,
      owned,
      total,
      scope,
      score,
      low: total > 0 && !reliable,
      reliable,
      keepRate,
      held,
    }
  })
  const scores = rows.filter((c) => c.reliable).map((c) => Number(c.score))
  const min = Math.min(...scores)
  const distinct = min < Math.max(...scores)
  const weakest = rows.filter((c) => distinct && c.reliable && Number(c.score) === min)
  // Break ties in favour of keeping a frequent reserve. Never mark a card both ways.
  const swapRate = Math.min(...weakest.map((c) => c.keepRate))
  const swap = new Set(weakest.filter((c) => c.keepRate === swapRate).map((c) => c.base))
  const candidates = rows
    .filter((c) => c.keepRate >= 0.5 && !swap.has(c.base))
    .sort((a, b) => b.keepRate - a.keepRate || b.total - a.total || a.base - b.base)
  const keep = new Set([...new Set(candidates.map((c) => c.base))].slice(0, 2))
  return rows.map((c) => ({
    ...c,
    lowest: weakest.includes(c),
    swap: swap.has(c.base) && match.exchangesLeft !== 0,
    keep: hand.has(c.id) && keep.has(c.base),
  }))
}
