import names from '../data/names.json' with { type: 'json' }
import { cardInfo } from './replay.ts'

declare const __ART_FILES__: string[]
const files = new Set(__ART_FILES__)

function lookup(dictionary: Record<number, string>) {
  return (id: number) => dictionary[id] ?? `#${id}`
}

export const character = lookup(names.characters)
export const career = lookup(names.careers)
export const sect = lookup(names.sects)
export const realm = lookup({ 1: '炼气', 2: '筑基', 3: '金丹', 4: '元婴', 5: '化神', 6: '返虚' })
export const talent = lookup(names.talents)
export const strategy = lookup(names.strategies)
export const npc = lookup(names.npcs)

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
  const artwork = related[base] ?? base
  return { src: art(`card-${artwork}.png`), related: artwork !== base }
}
