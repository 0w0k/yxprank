import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, RotateCcw, Search } from 'lucide-react'
import { career, strategy, visitor } from '../catalog.ts'
import { GameIcon } from '../GameIcon.tsx'
import { format } from './model.ts'
import { chosen, type Filters, type Sample } from './samples.ts'
import './filters.css'

interface Props {
  filters: Filters
  source: Sample[]
  onChange: (filters: Filters) => void
}

function counts(source: Sample[], filters: Filters) {
  const careers = new Map<number, number>()
  const strategies = new Map<number, number>()
  for (const game of source) {
    const picks = chosen(game)
    if (filters.strategy === undefined || picks.has(filters.strategy))
      careers.set(game.career, (careers.get(game.career) ?? 0) + 1)
    if (filters.career === undefined || game.career === filters.career) {
      for (const id of picks) strategies.set(id, (strategies.get(id) ?? 0) + 1)
    }
  }
  return {
    careers: [...careers].sort(([a], [b]) => a - b),
    strategies: [...strategies].sort((a, b) => b[1] - a[1] || a[0] - b[0]),
  }
}

export function DetailFilters({ filters, source, onChange }: Props) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const picker = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const { careers, strategies } = useMemo(() => counts(source, filters), [source, filters])
  const id = filters.strategy
  useEffect(() => {
    if (!open) return
    // Mobile Safari can blur the search box before a tapped option receives its click.
    function outside(event: PointerEvent | FocusEvent) {
      if (!picker.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
    }
  }, [open])
  const results = open
    ? strategies.filter(([key]) => [strategy(key), visitor(key), '#' + key].join(' ').includes(query.trim()))
    : []
  function select(strategy?: number) {
    onChange({ ...filters, strategy })
    setOpen(false)
    trigger.current?.focus()
  }
  return (
    <div className="detail-filters">
      <div
        className="strategy-picker"
        ref={picker}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setOpen(false)
            trigger.current?.focus()
          }
        }}
      >
        <span>百家之道</span>
        <button
          ref={trigger}
          className="filter-trigger"
          aria-label="筛选百家之道"
          aria-expanded={open}
          onClick={() => {
            setQuery('')
            setOpen(!open)
          }}
        >
          {id !== undefined && <GameIcon kind="strategies" id={id} />}
          <span>{id === undefined ? '全部策略' : strategy(id)}</span>
          <ChevronDown size={16} />
        </button>
        {open && (
          <div className="strategy-menu">
            <label>
              <Search size={16} />
              <input
                autoFocus={window.matchMedia('(pointer: fine)').matches}
                type="search"
                aria-label="搜索百家之道"
                placeholder="策略、修道者或 ID"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (!e.nativeEvent.isComposing && e.key === 'Enter' && results.length)
                    select(results[0]![0])
                }}
              />
            </label>
            <button aria-pressed={id === undefined} onClick={() => select()}>
              全部策略
            </button>
            <div className="strategy-options">
              {results.map(([key, count]) => (
                <button key={key} aria-pressed={id === key} onClick={() => select(key)}>
                  <GameIcon kind="strategies" id={key} />
                  <span>
                    {strategy(key)}
                    <small>
                      {visitor(key)} · #{key}
                    </small>
                  </span>
                  <small>{format(count)} 局</small>
                </button>
              ))}
              {!results.length && <p>没有匹配的策略</p>}
            </div>
          </div>
        )}
      </div>
      <label className="career-picker">
        副职业
        <select
          aria-label="筛选副职业"
          value={filters.career ?? ''}
          onChange={(e) =>
            onChange({ ...filters, career: e.target.value === '' ? undefined : Number(e.target.value) })
          }
        >
          <option value="">全部副职业</option>
          {filters.career !== undefined && !careers.some(([c]) => c === filters.career) && (
            <option value={filters.career}>{career(filters.career)} · 0 局</option>
          )}
          {careers.map(([key, count]) => (
            <option key={key} value={key}>
              {career(key)} · {format(count)} 局
            </option>
          ))}
        </select>
      </label>
      <button
        className="clear-filters"
        onClick={() => onChange({})}
        disabled={id === undefined && filters.career === undefined}
      >
        <RotateCcw size={14} />
        重置
      </button>
      <small>按整局选过的策略和最终副职业筛选</small>
    </div>
  )
}
