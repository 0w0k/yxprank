import { useEffect, useMemo, useState } from 'react'
import { career, strategy } from '../catalog.ts'
import { filterGames, summarize, unpackSamples, type Filters, type Samples } from './samples.ts'

// Keep local builds usable via file:// while Pages downloads only the active hero.
declare const __SAMPLE_DIR__: string

async function loadSamples(hero: number, signal: AbortSignal) {
  const packed = document.getElementById('hero-' + hero + '.bin')?.textContent
  if (packed) return unpackSamples(packed)
  const folder = import.meta.env.DEV ? 'data/samples' : __SAMPLE_DIR__
  const response = await fetch('./' + folder + '/' + hero + '.bin', { signal })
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

export function useDetail(hero: number | undefined, filters: Filters) {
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
    const source = Object.values(data).flat()
    const games = filterGames(source, filters)
    return { ...summarize(games), source, games, data }
  }, [data, filters])
  return { detail, failed: !!current && !data }
}

export type Detail = NonNullable<ReturnType<typeof useDetail>['detail']>
