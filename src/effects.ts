import effects from '../data/effects.json' with { type: 'json' }
import {
  cardName,
  career,
  character,
  npc,
  realm,
  strategy,
  talent,
  visitor,
  wiki,
  type IconKind,
} from './catalog.ts'
import { cardInfo } from './replay.ts'

const cards: Record<number, string> = { ...effects.Card, ...wiki?.effects.Card }
const talents: Record<number, string> = { ...effects.Talent, ...wiki?.effects.Talent }
const strategies: Record<number, string> = { ...effects.XianMoStrategy, ...wiki?.effects.XianMoStrategy }
const skips: Record<number, string> = effects.npc
const initial: Record<number, number> = effects.avatar
const careers: Record<number, string> = effects.career

export function effect(kind: IconKind, id: number, exact: boolean) {
  if (kind === 'cards') {
    const { base, level, realmId } = cardInfo(id)
    const label = realmId ? realm(realmId) : level + '级'
    if (!exact && id === base && cards[base + 10000]) {
      const levels = Array.from({ length: realmId ? 6 : 3 }, (_, i) => cards[base + i * 10000])
      return {
        title: cardName(id),
        subtitle: realmId ? '各境界效果' : '各等级效果',
        text: levels
          .map((text, i) => text && (realmId ? realm(i + 1) : i + 1 + '级') + '　' + text)
          .filter(Boolean)
          .join('\n'),
      }
    }
    return { title: cardName(id), subtitle: label, text: cards[id] ?? cards[base] }
  }
  if (kind === 'avatar') {
    const first = initial[id]!
    return { title: character(id), subtitle: '初始仙命 · ' + talent(first), text: talents[first] }
  }
  if (kind === 'career') return { title: career(id), subtitle: '副职业', text: careers[id] }
  if (kind === 'talents')
    return {
      title: talent(id),
      subtitle: '仙命',
      text: id === 0 ? '复盘没有记录本次选择，无法确定效果。' : talents[id],
    }
  if (kind === 'npc' || id < 1000) return { title: npc(id), subtitle: '百家之道 · 跳过', text: skips[id] }
  return { title: strategy(id), subtitle: '百家之道 · ' + visitor(id), text: strategies[id] }
}
