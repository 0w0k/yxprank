import raw from '../../data/analysis.json?raw'

export type Category = 'talents' | 'strategies' | 'cards'
export const categories = { talents: '持有仙命', strategies: '百家之道选择', cards: '上场牌' }

type Counts = Record<number, number[]>

export interface Hero {
  samples: number
  rounds: number
  wins: number
  placements: number[]
  talents: Counts
  strategies: Counts
  cards: Counts
}

interface Version {
  audit: Record<string, number>
  modes: Record<number, number>
  heroes: Record<number, Hero>
  start: number
  end: number
}

export const report: {
  revision: string
  versions: Record<string, Version>
  threshold: number
  seasonMec: number
  battleRank: number
  gameMode: number
} = JSON.parse(raw)
if (report.battleRank !== 0 || report.gameMode !== 3) throw new Error('角色分析只接受天梯第一名数据')

function addCounts(target: number[], values: number[]) {
  values.forEach((value, i) => {
    target[i] = (target[i] ?? 0) + value
  })
}

function addTotals(target: Record<string, number>, values: Record<string, number>) {
  for (const [key, count] of Object.entries(values)) target[key] = (target[key] ?? 0) + count
}

// Pool counts before computing any rates, so small patches are not over-weighted.
function combine(versions: Version[]): Version {
  const result: Version = { audit: {}, modes: {}, heroes: {}, start: Infinity, end: 0 }
  for (const v of versions) {
    result.start = Math.min(result.start, v.start ?? Infinity)
    result.end = Math.max(result.end, v.end ?? 0)
    addTotals(result.audit, v.audit)
    addTotals(result.modes, v.modes)
    for (const [id, hero] of Object.entries(v.heroes)) {
      const row: Hero = (result.heroes[Number(id)] ??= {
        samples: 0,
        rounds: 0,
        wins: 0,
        placements: [],
        talents: {},
        cards: {},
        strategies: {},
      })
      row.samples += hero.samples
      row.rounds += hero.rounds
      row.wins += hero.wins
      addCounts(row.placements, hero.placements)
      for (const key of Object.keys(categories) as Category[]) {
        for (const [item, counts] of Object.entries(hero[key])) {
          addCounts((row[key][Number(item)] ??= []), counts)
        }
      }
    }
  }
  return result
}

export const versions = Object.keys(report.versions).sort((a, b) =>
  b.localeCompare(a, 'en', { numeric: true }),
)
export const all = combine(Object.values(report.versions))
export const format = (n: number) => n.toLocaleString('zh-CN')
export const percent = (n: number) => (n * 100).toFixed(1) + '%'
export const versionLabel = (v: string) =>
  v ? v.split('.').map(Number).join('.') : `${versions.length} 版本合计`

export function top(counts: Counts, column: number, excludeZero = false) {
  let best = -1
  for (const [id, row] of Object.entries(counts)) {
    if (excludeZero && id === '0') continue
    if (row[column]! > (counts[best]?.[column] ?? -1)) best = Number(id)
  }
  return best
}

export const columns = {
  talents: ['末轮持有率', '末轮持有', '首轮后新增', '曾持有视角', '持有轮次', '轮胜率'],
  cards: ['末轮上场率', '末轮上场', '曾上场视角', '上场轮次', '上场张次', '轮胜率'],
  strategies: ['选择率', '选择次数', '提供次数', '选择视角', '视角覆盖率'],
}

export function values(hero: Hero, category: Category, id: number) {
  const row = hero[category][id]!
  if (category === 'strategies') {
    const [offered, chosen, views] = row as [number, number, number]
    return [chosen / offered, chosen, offered, views, views / hero.samples]
  }
  const [ever, last, rounds, wins, extra] = row as [number, number, number, number, number]
  const middle = category === 'cards' ? [ever, rounds, extra] : [extra, ever, rounds]
  return [last / hero.samples, last, ...middle, wins / rounds]
}
