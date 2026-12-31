import { useEffect, useMemo, useState } from 'react'
import raw from '../../data/samples.json?raw'
import { career, strategy } from '../catalog.ts'
import { report } from './model.ts'
import { filterGames, summarize, unpackSamples, type Filters, type Samples } from './samples.ts'

// Keep local builds usable via file:// while Pages downloads only the active hero.
const payloads: Record<number, string> | null = import.meta.env.MODE === 'pages' ? null : JSON.parse(raw)

async function loadSamples(hero: number, signal: AbortSignal) {
  if (payloads) return unpackSamples(payloads[hero]!)
  const response = await fetch(`./samples/${report.revision}/${hero}.bin`, { signal })
  if (!response.ok) throw new Error(`Cannot load samples: ${response.status}`)
  return unpackSamples(await response.arrayBuffer())
}

export function filterLabel(filters: Filters) {
  return [
    filters.career !== undefined && career(filters.career),
    filters.strategy !== undefined && strategy(filters.strategy) + ' #' + filters.strategy,
  ]
    .filter(Boolean)
    .join(' · ')
}

export function useDetail(hero: number | undefined, version: string, filters: Filters) {
  const [loaded, setLoaded] = useState<{ hero: number; data?: Samples }>()
  useEffect(() => {
    if (hero === undefined) return
    const controller = new AbortController()
    loadSamples(hero, controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setLoaded({ hero, data })
      },
      () => {
        if (!controller.signal.aborted) setLoaded({ hero })
      },
    )
    return () => controller.abort()
  }, [hero])
  const current = loaded?.hero === hero ? loaded : undefined
  const data = current?.data
  const detail = useMemo(() => {
    if (!data) return
    const source = version ? (data[version] ?? []) : Object.values(data).flat()
    const games = filterGames(source, filters)
    return { ...summarize(games), source, games, data }
  }, [data, version, filters])
  return { detail, failed: !!current && !data }
}

export type Detail = NonNullable<ReturnType<typeof useDetail>['detail']>
