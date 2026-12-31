import names from '../data/names.json' with { type: 'json' }
import effects from '../data/effects.json' with { type: 'json' }
import { cardInfo } from './replay.ts'

declare const __ART_FILES__: string[]
declare const __GAME_ICONS__: Record<string, [string, string]>
declare const __WIKI__: {
  revision: string
  icons: Record<string, string>
  names: Record<'cards' | 'talents' | 'strategies', Record<number, string>>
  effects: {
    Card: Record<number, string>
    Talent: Record<number, string>
    XianMoStrategy: Record<number, string>
    visitors: Record<number, number>
  }
} | null

export const wiki = __WIKI__
const files = new Set(__ART_FILES__)
const icons = __GAME_ICONS__

function lookup(dictionary: Record<number, string>) {
  return (id: number) => dictionary[id] ?? `#${id}`
}

export const character = lookup(names.characters)
export const career = lookup(names.careers)
export const sect = lookup(names.sects)
export const realm = lookup({ 1: '炼气', 2: '筑基', 3: '金丹', 4: '元婴', 5: '化神', 6: '返虚' })
export const talent = lookup({
  ...effects.talentNames,
  ...names.talents,
  ...wiki?.names.talents,
  0: '未记录选中仙命',
})
const strategyLabel = lookup({ ...effects.strategyNames, ...names.strategies, ...wiki?.names.strategies })
export const npc = lookup(names.npcs)
export function strategy(id: number) {
  if (id >= 1000) return strategyLabel(id)
  const bonus = id === 24 ? ' +3' : id === 25 ? ' +5' : ''
  return `跳过 · ${npc(id)}${bonus}`
}
const visitors: Record<number, number> = { ...effects.visitors, ...wiki?.effects.visitors }
export const visitor = (id: number) => npc(visitors[id] ?? id)

const baseName = lookup({ ...names.cards, ...wiki?.names.cards })
const related: Record<number, number> = names.relatedArt

export function cardName(id: number) {
  return baseName(cardInfo(id).base)
}

export function art(file: string) {
  return files.has(file) ? `./art/${file}` : undefined
}

export function cardArt(id: number) {
  const { base } = cardInfo(id)
  const file = wiki?.icons['cards-' + base]
  if (file) return { src: './wiki/' + file, note: '' }
  const icon = icons['cards-' + base]
  if (icon) {
    const shared = wiki?.icons[icon[0].replace(/^Card_/, 'cards-')]
    return { src: shared ? './wiki/' + shared : art(icon[0] + '.png'), note: icon[1] }
  }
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
  const file = wiki?.icons[type + '-' + id]
  if (file) return { src: './wiki/' + file, note: '' }
  const icon = icons[type + '-' + id]
  return { src: icon ? art(icon[0] + '.png') : art(`${type}-${id}.png`), note: icon?.[1] }
}
