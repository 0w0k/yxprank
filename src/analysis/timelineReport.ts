import { cardName, character, realm, strategy, talent } from '../catalog.ts'
import { versionLabel } from './model.ts'
import { averageExchanges } from './timeline.ts'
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
    ]
    const append = (
      title: string,
      counts: Record<number, number>,
      label: (id: number) => string,
      offers?: Record<number, number>,
    ) => {
      for (const key of Object.keys(offers ?? counts)) {
        const id = Number(key)
        const count = counts[id] ?? 0
        const base = offers?.[id] ?? views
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
  }
  return rows
}
