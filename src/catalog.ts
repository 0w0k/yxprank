import names from '../data/names.json' with { type: 'json' }
import effects from '../data/effects.json' with { type: 'json' }
import { cardInfo } from './replay.ts'

declare const __ART_FILES__: string[]
declare const __GAME_ICONS__: Record<string, [string, string]>
const files = new Set(__ART_FILES__)
const icons = __GAME_ICONS__

function lookup(dictionary: Record<number, string>) {
  return (id: number) => dictionary[id] ?? `#${id}`
}

export const character = lookup(names.characters)
export const career = lookup(names.careers)
export const sect = lookup(names.sects)
export const realm = lookup({ 1: '炼气', 2: '筑基', 3: '金丹', 4: '元婴', 5: '化神', 6: '返虚' })
export const talent = lookup({ ...effects.talentNames, ...names.talents, 0: '未记录选中仙命' })
const strategyLabel = lookup({ ...effects.strategyNames, ...names.strategies })
export const npc = lookup(names.npcs)
export const strategy = (id: number) => (id < 1000 ? `跳过 · ${npc(id)}` : strategyLabel(id))
export const visitor = (id: number) => npc((effects.visitors as Record<number, number>)[id] ?? id)

const baseName = lookup(names.cards)
const related: Record<number, number> = names.relatedArt

export function cardName(id: number) {
  return baseName(cardInfo(id).base)
}

export function art(file: string) {
  return files.has(file) ? `./art/${file}` : undefined
}

export function cardArt(id: number) {
  const { base } = cardInfo(id)
  const icon = icons['cards-' + base]
  if (icon) return { src: art(icon[0] + '.png'), note: icon[1] }
  const artwork = related[base] ?? base
  return {
    src: art(`card-${artwork}.png`),
    note: artwork !== base ? '同系牌插图' : '',
  }
}

export type IconKind = 'cards' | 'talents' | 'strategies' | 'npc' | 'career' | 'avatar'
export function gameIcon(kind: IconKind, id: number) {
  if (kind === 'cards') return cardArt(id)
  const type = kind === 'strategies' && id < 1000 ? 'npc' : kind
  const icon = icons[type + '-' + id]
  return { src: icon ? art(icon[0] + '.png') : art(`${type}-${id}.png`), note: icon?.[1] }
}
