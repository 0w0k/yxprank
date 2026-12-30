import { cardInfo } from '../replay.ts'

// [round win flag, slot one, slot two, ...] with unlocked ordinary attacks preserved.
export type Boards = Record<string, Record<number, number[][]>>
export interface Lineup {
  cards: number[]
  count: number
  wins: number
}

export async function unpackBoards(encoded: string): Promise<Boards> {
  const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0))
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream).json()
}

export function groupBoards(
  data: Boards,
  version: string,
  round: number,
  exact: boolean,
  ignoreOrder = false,
) {
  const groups = new Map<string, Lineup>()
  for (const patch of version ? [data[version]] : Object.values(data)) {
    for (const record of patch?.[round] ?? []) {
      const cards = record.slice(1).map((id) => (exact ? id : cardInfo(id).base))
      if (ignoreOrder) cards.sort((a, b) => a - b)
      const key = cards.join(',')
      const row = groups.get(key) ?? { cards, count: 0, wins: 0 }
      row.count++
      row.wins += record[0]!
      groups.set(key, row)
    }
  }
  return Array.from(groups.values()).sort((a, b) => b.count - a.count || b.wins - a.wins)
}
