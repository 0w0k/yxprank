import { useMemo, useState } from 'react'
import { ArrowDownUp, Search } from 'lucide-react'
import { GameIcon } from '../GameIcon.tsx'
import { cardName } from '../catalog.ts'
import { handSummary, type HandCard } from './hands.ts'
import { format, percent } from './model.ts'
import { averageHand } from './timeline.ts'
import type { Summary } from './samples.ts'
import './hands.css'

const columns = { held: '在手率', reserved: '仅在手次数', played: '上场率', next: '下轮上场率' }
type SortKey = keyof typeof columns
const metrics = Object.keys(columns) as SortKey[]

function score(card: HandCard, key: SortKey) {
  if (key === 'next') return card.eligible ? card.next / card.eligible : null
  return card[key]
}

function Ratio({ count, total }: { count: number; total: number }) {
  if (!total) return <>—</>
  const rate = count / total
  return (
    <span className="hand-ratio">
      <b>{rate > 0 && rate < 0.001 ? '<0.1%' : percent(rate)}</b>
      <small>
        {format(count)} / {format(total)}
      </small>
    </span>
  )
}

export function Hands({ rounds }: { rounds: Summary['rounds'] }) {
  const [selected, setSelected] = useState(0)
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(30)
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'held', desc: true })
  const round = selected <= rounds.length ? selected : 0
  const summary = useMemo(() => handSummary(round ? [rounds[round - 1]!] : rounds), [round, rounds])
  const max = Math.max(1, ...rounds.map((row) => averageHand(row.totals) ?? 0))
  const cards = summary.cards
    .filter((card) => (cardName(card.id) + ' #' + card.id).includes(query.trim()))
    .sort((a, b) => {
      const x = score(a, sort.key),
        y = score(b, sort.key)
      if (x === null || y === null) return Number(x === null) - Number(y === null)
      return (x - y) * (sort.desc ? -1 : 1) || b.eligible - a.eligible || b.held - a.held || a.id - b.id
    })
  function select(value: number) {
    setSelected(value)
    setLimit(30)
  }
  return (
    <section className="hand-report">
      <div className="hand-head">
        <h3>
          {round ? '第 ' + round + ' 轮' : '全部轮次'} · 平均手牌{' '}
          <strong>{averageHand(summary)?.toFixed(2) ?? '—'}</strong> 张
        </h3>
        <span>
          有效记录 {format(summary.handSamples)} 轮 · 空手率{' '}
          {summary.handSamples ? percent(summary.emptyHands / summary.handSamples) : '—'}
        </span>
        <button className="outline" aria-pressed={!round} onClick={() => select(0)}>
          全部轮次
        </button>
      </div>
      <div className="hand-chart" aria-label="逐轮平均手牌，点击筛选轮次">
        {rounds.map(({ round: n, totals }) => {
          const mean = averageHand(totals)
          return (
            <button
              key={n}
              aria-pressed={round === n}
              onClick={() => select(round === n ? 0 : n)}
              title={`第 ${n} 轮 · ${format(totals.handSamples)} 局，平均 ${mean?.toFixed(2) ?? '—'} 张`}
              aria-label={`第 ${n} 轮，平均手牌 ${mean?.toFixed(2) ?? '—'} 张`}
            >
              <span>{mean?.toFixed(2) ?? '—'}</span>
              <i style={{ height: ((mean ?? 0) / max) * 5 + 'rem' }} />
              <span>{n}</span>
            </button>
          )
        })}
      </div>
      <div className="rank-tools">
        <small>点击柱形查看该轮，再点一次返回全部。平均手牌包含空手，重复牌按张数计。</small>
        <label>
          <Search size={15} />
          <input
            type="search"
            placeholder="搜索手牌名称或 ID"
            aria-label="搜索手牌名称或 ID"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setLimit(30)
            }}
          />
        </label>
      </div>
      <p className="hand-note">
        「仅在手」表示当轮手里有这张牌，阵容里没有。「下轮上场率」以其中还有下一轮的记录为分母，合并同牌不同等级。手牌 CSV 包含全部轮次。
      </p>
      <div className="scroll-table">
        <table className="rank-table hand-table">
          <thead>
            <tr>
              <th>手牌 · {cards.length}</th>
              {metrics.map((key) => (
                <th
                  key={key}
                  aria-sort={sort.key === key ? (sort.desc ? 'descending' : 'ascending') : 'none'}
                >
                  <button onClick={() => setSort({ key, desc: key !== sort.key || !sort.desc })}>
                    {columns[key]} <ArrowDownUp size={14} />
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {cards.slice(0, limit).map((card) => (
              <tr key={card.id}>
                <td>
                  <GameIcon kind="cards" id={card.id} />
                  {cardName(card.id)}
                  <small>#{card.id}</small>
                </td>
                <td>
                  <Ratio count={card.held} total={summary.handSamples} />
                </td>
                <td>{format(card.reserved)}</td>
                <td>
                  <Ratio count={card.played} total={summary.views} />
                </td>
                <td>
                  <Ratio count={card.next} total={card.eligible} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!cards.length && (
        <p className="note">
          {query
            ? '没有匹配的手牌'
            : summary.handSamples
              ? '本轮所有有效记录均为空手。'
              : '本轮没有手牌记录。'}
        </p>
      )}
      {cards.length > limit && (
        <button className="outline more" onClick={() => setLimit(limit + 50)}>
          继续显示 · 剩余 {format(cards.length - limit)} 项
        </button>
      )}
    </section>
  )
}
