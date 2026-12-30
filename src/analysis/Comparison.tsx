import { useState } from 'react'
import { GameIcon } from '../GameIcon.tsx'
import { ArrowDownUp } from 'lucide-react'
import { all, columns, format, percent, report, versionLabel, versions, type Category } from './model.ts'

function rate(heroId: number, section: Category, item: number, version: string) {
  const stats = (version ? report.versions[version]! : all).heroes[heroId]
  if (!stats) return { numerator: 0, denominator: 0, ratio: null }
  const row = stats[section][item]
  const numerator = row?.[1] ?? 0
  const denominator = section === 'strategies' ? (row?.[0] ?? 0) : stats.samples
  return { numerator, denominator, ratio: denominator ? numerator / denominator : null }
}

interface Props {
  heroId: number
  category: Category
  items: { id: number; label: string }[]
}

export function Comparison({ heroId, category, items }: Props) {
  const [sort, setSort] = useState({ index: 0, desc: true })
  const keys = ['', ...versions]
  const rows = items.map((item) => ({
    ...item,
    rates: keys.map((key) => rate(heroId, category, item.id, key)),
  }))
  rows.sort((a, b) => {
    const x = a.rates[sort.index]!,
      y = b.rates[sort.index]!
    if (x.ratio === null || y.ratio === null) return Number(x.ratio === null) - Number(y.ratio === null)
    return (x.ratio - y.ratio) * (sort.desc ? -1 : 1) || y.denominator - x.denominator
  })
  return (
    <div className="scroll-table">
      <table className="rank-table comparison">
        <thead>
          <tr>
            <th>
              {columns[category][0]} · {items.length}
            </th>
            {keys.map((key, i) => (
              <th key={key} aria-sort={sort.index === i ? (sort.desc ? 'descending' : 'ascending') : 'none'}>
                <button onClick={() => setSort({ index: i, desc: i !== sort.index || !sort.desc })}>
                  {versionLabel(key)}
                  <ArrowDownUp size={14} />
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td>
                <GameIcon kind={category} id={row.id} />
                {row.label}
                <small>#{row.id}</small>
              </td>
              {row.rates.map(({ ratio, numerator, denominator }, i) => (
                <td key={i}>
                  {ratio === null ? (
                    '未提供'
                  ) : (
                    <>
                      <b>{percent(ratio)}</b>
                      <small>
                        {format(numerator)} / {format(denominator)}
                      </small>
                    </>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
