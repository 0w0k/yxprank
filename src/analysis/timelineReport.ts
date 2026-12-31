import { cardName, character, realm, strategy, talent } from '../catalog.ts'
import { versionLabel } from './model.ts'
import { averageExchanges, averageHand } from './timeline.ts'
import { handSummary } from './hands.ts'
import type { Summary } from './samples.ts'

export function timelineCsv(hero: number, version: string, rounds: Summary['rounds']) {
  const rows = [
    [
      '版本',
      '角色',
      '轮次',
      '主视角数',
      '胜场',
      '修为合计',
      '命元合计',
      '估算换牌总次数',
      '换牌有效视角数',
      '平均换牌次数（估算）',
      '手牌总张数',
      '手牌有效视角数',
      '平均手牌张数',
      '空手视角数',
      '事件',
      'ID',
      '名称',
      '次数',
      '分母',
      '比例',
    ],
  ]
  for (const stats of rounds) {
    const { views, wins, exp, life, estimatedExchanges, exchangeSamples } = stats.totals
    const fields = [
      versionLabel(version),
      character(hero),
      stats.round,
      views,
      wins,
      exp,
      life,
      exchangeSamples ? estimatedExchanges : '',
      exchangeSamples,
      averageExchanges(stats.totals) ?? '',
      stats.totals.handSize,
      stats.totals.handSamples,
      averageHand(stats.totals) ?? '',
      stats.totals.emptyHands,
    ]
    const append = (
      title: string,
      counts: Record<number, number>,
      label: (id: number) => string,
      offers?: Record<number, number>,
      samples = views,
    ) => {
      for (const key of Object.keys(offers ?? counts)) {
        const id = Number(key)
        const count = counts[id] ?? 0
        const base = offers?.[id] ?? samples
        rows.push([...fields, title, id, label(id), count, base, count / base].map(String))
      }
    }
    append('境界', stats.realms, realm)
    append('突破', stats.breakthroughs, realm)
    append('仙命选择', stats.picks, talent)
    append('持有仙命', stats.held, talent)
    append(stats.round === 1 ? '初始仙命' : '新增仙命', stats.gained, talent)
    append('百家之道', stats.strategies, strategy, stats.offers)
    append('道韵', stats.dao, cardName)
    append('上场牌', stats.cards, cardName)
    append('在手牌', stats.hand, cardName, undefined, stats.totals.handSamples)
    append('仅在手', stats.handOnly, cardName, undefined, stats.totals.handSamples)
    append('仅在手后下轮上场', stats.nextPlayed, cardName, stats.nextEligible)
  }
  return rows
}

export function handCsv(hero: number, version: string, rounds: Summary['rounds']) {
  const rows = [
    [
      '版本',
      '角色',
      '轮次',
      '有效手牌记录',
      '手牌总张数',
      '平均手牌张数',
      '空手次数',
      '卡牌 ID',
      '名称',
      '在手次数',
      '在手率',
      '仅在手次数',
      '上场次数',
      '对战轮数',
      '上场率',
      '仅在手且有下轮',
      '下轮上场次数',
      '下轮上场率',
    ],
  ]
  function append(label: string, source: Summary['rounds']) {
    const s = handSummary(source)
    const fields = [
      versionLabel(version),
      character(hero),
      label,
      s.handSamples,
      s.handSize,
      averageHand(s) ?? '',
      s.emptyHands,
    ]
    if (!s.cards.length)
      rows.push([...fields, ...Array(rows[0]!.length - fields.length).fill('')].map(String))
    for (const c of s.cards) {
      rows.push(
        [
          ...fields,
          c.id,
          cardName(c.id),
          c.held,
          c.held / s.handSamples,
          c.reserved,
          c.played,
          s.views,
          c.played / s.views,
          c.eligible,
          c.next,
          c.eligible ? c.next / c.eligible : '',
        ].map(String),
      )
    }
  }
  append('全部轮次', rounds)
  for (const row of rounds) append(String(row.round), [row])
  return rows
}
