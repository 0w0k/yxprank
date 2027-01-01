import { useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Swords,
  Sprout,
  ScrollText,
  Layers3,
  GalleryHorizontalEnd,
} from 'lucide-react'
import type { Detail } from './useDetail.ts'
import { cardName, realm, talent, strategy } from '../catalog.ts'
import { format, percent } from './model.ts'
import { averageExchanges, averageHand, type RoundStats } from './timeline.ts'
import { GameIcon } from '../GameIcon.tsx'
import { Decks } from './Decks.tsx'
import type { Category } from './model.ts'
import './timeline.css'

function rateLabel(rate: number) {
  if (rate > 0 && rate < 0.001) return '<0.1%'
  if (rate < 1 && rate > 0.999) return '>99.9%'
  return percent(rate)
}

const ranked = (counts: Record<number, number>) =>
  Object.keys(counts)
    .map(Number)
    .sort((a, b) => counts[b]! - counts[a]!)

function Breakdown({
  title,
  counts,
  label,
  total,
  offers,
  gained,
  kind,
}: {
  title: string
  counts: Record<number, number>
  label: (id: number) => string
  total: number
  offers?: Record<number, number>
  gained?: Record<number, number>
  kind?: Category
}) {
  const [expanded, setExpanded] = useState(false)
  const ids = ranked(counts)
  if (offers) ids.push(...ranked(offers).filter((id) => !(id in counts)))
  if (offers && kind === 'cards') {
    // Keep one-off observations from hiding common choices in the collapsed list.
    const rate = (id: number) => (counts[id] ?? 0) / offers[id]!
    ids.sort((a, b) => Number(offers[b]! >= 10) - Number(offers[a]! >= 10) || rate(b) - rate(a))
  }
  if (!ids.length) return null
  return (
    <div className="breakdown">
      <div className="break-title">
        <strong>{title}</strong>
        <small>
          {offers && kind === 'cards' ? '选中 / 提供 · 优先展示 ≥10 次' : offers ? '选中 / 提供 · 选择率' : gained ? '本轮新增 · 持有数 · 持有率' : '视角数 · 占本轮'}
        </small>
      </div>
      <div className={expanded ? 'break-items expanded' : 'break-items'}>
        {ids.slice(0, expanded ? ids.length : 4).map((id) => {
          const count = counts[id] ?? 0
          const base = offers?.[id] ?? total
          const rate = count / base
          return (
            <div className="break-row" key={id} title={`ID ${id} · ${format(count)} / ${format(base)}`}>
              <span>
                {kind && <GameIcon kind={kind} id={id} />}
                {label(id)}
              </span>
              {gained && <small>+{format(gained[id] ?? 0)}</small>}
              <span>
                {format(count)}
                {offers && ' / ' + format(base)}
              </span>
              <b style={{ backgroundSize: percent(rate) + ' 100%' }}>{rateLabel(rate)}</b>
            </div>
          )
        })}
      </div>
      {ids.length > 4 && (
        <button onClick={() => setExpanded(!expanded)}>
          {expanded ? '收起' : `全部 ${ids.length} 项`} <ChevronRight size={14} />
        </button>
      )}
    </div>
  )
}

export function Events({ stats, round }: { stats: RoundStats; round: number }) {
  const { totals, breakthroughs, realms, held, gained, picks, strategies, offers, dao } = stats
  const { views, exp } = totals
  return (
    <div className="round-events">
      <h3>
        <Sprout />
        境界与仙命 <small>平均修为 {(exp / views).toFixed(1)}</small>
      </h3>
      <div className="realms">
        {ranked(realms).map((id) => (
          <span key={id}>
            {realm(id)} {rateLabel(realms[id]! / views)}
          </span>
        ))}
      </div>
      <div className="break-grid">
        <Breakdown title="本轮突破" counts={breakthroughs} label={realm} total={views} />
        <Breakdown kind="talents" title="仙命选择" counts={picks} label={talent} total={views} />
        <Breakdown
          title="持有仙命"
          kind="talents"
          counts={held}
          label={talent}
          total={views}
          gained={round > 1 ? gained : undefined}
        />
      </div>
      {(totals.strategies > 0 || totals.dao > 0) && (
        <>
          <h3>
            <ScrollText />
            本轮机缘
          </h3>
          <div className="break-grid">
            <Breakdown
              title={`百家之道 · ${format(totals.strategies)} 局`}
              counts={strategies}
              kind="strategies"
              label={strategy}
              total={views}
              offers={offers}
            />
            <Breakdown
              title={`道韵选择 · ${format(totals.dao)} 次`}
              counts={dao}
              offers={stats.daoOffers}
              kind="cards"
              label={cardName}
              total={views}
            />
          </div>
        </>
      )}
    </div>
  )
}

export function Battle({
  detail,
  filterLabel,
  hero,
  stats,
}: {
  hero: number
  detail: Detail
  filterLabel: string
  stats: RoundStats & { round: number }
}) {
  const { views, wins, life } = stats.totals
  return (
    <div className="round-events">
      <h3>
        <Layers3 />
        对战阵容
      </h3>
      <Decks
        games={detail.games}
        filterLabel={filterLabel}
        key={[hero, filterLabel].join(':')}
        hero={hero}
        round={stats.round}
        views={views}
      />
      <Breakdown
        key={hero + stats.round}
        kind="cards"
        title="上场牌"
        counts={stats.cards}
        label={cardName}
        total={views}
      />
      <h3>
        <GalleryHorizontalEnd />
        手牌统计 <small>平均 {averageHand(stats.totals)?.toFixed(2) ?? '—'} 张</small>
      </h3>
      {stats.totals.handSamples ? (
        <>
          <p className="hand-note">
            {format(stats.totals.handSamples)} 局有记录，其中 {format(stats.totals.emptyHands)}{' '}
            局空手。「仅在手」表示这张牌当轮未上场。
          </p>
          <div className="break-grid">
            <Breakdown
              key={'hand' + stats.round}
              kind="cards"
              title="在手牌"
              counts={stats.hand}
              label={cardName}
              total={stats.totals.handSamples}
            />
            <Breakdown
              key={'reserve' + stats.round}
              kind="cards"
              title="仅在手"
              counts={stats.handOnly}
              label={cardName}
              total={stats.totals.handSamples}
            />
          </div>
        </>
      ) : (
        <p className="hand-note">本轮没有手牌记录。</p>
      )}
      <h3>
        <Swords />
        战果 <small>平均剩余命元 {(life / views).toFixed(1)}</small>
      </h3>
      <div className="result-bar">
        <span>胜 {format(wins)}</span>
        <div>
          <div style={{ width: percent(wins / views) }} />
        </div>
        <span>未胜 {format(views - wins)}</span>
      </div>
    </div>
  )
}

function Frequency({ value, views }: { value: number; views: number }) {
  return value ? (
    <span className="frequency" title={`${format(value)} / ${format(views)}`}>
      <i style={{ opacity: 0.09 + (0.44 * value) / views }} />
      {rateLabel(value / views)}
    </span>
  ) : (
    <span className="absent">—</span>
  )
}

export function Timeline({
  hero,
  detail,
  filterLabel,
}: {
  hero: number
  detail: Detail
  filterLabel: string
}) {
  const { rounds } = detail
  const [selected, setSelected] = useState(1)
  const [decksOnly, setDecksOnly] = useState(false)
  const current = rounds[Math.min(rounds.length, selected) - 1]!
  const { round, totals } = current
  const change = (number: number) => {
    setSelected(number)
    document.getElementById('round-' + number)?.scrollIntoView({ block: 'nearest' })
  }

  return (
    <div className="lifecycle">
      <div className="round-index">
        <h3>
          对局进程 <small>共 {rounds.length} 轮 · 换牌次数为估算值</small>
        </h3>
        <div className="round-labels">
          <span>轮次</span>
          <span>突破</span>
          <span>百家之道</span>
          <span>道韵</span>
          <span>平均换牌</span>
          <span>平均手牌</span>
        </div>
        <div className="round-list">
          {rounds.map(({ round: n, totals: t }) => (
            <button key={n} id={`round-${n}`} aria-pressed={round === n} onClick={() => setSelected(n)}>
              <strong>第 {n} 轮</strong>
              <Frequency value={t.advanced} views={t.views} />
              <Frequency value={t.strategies} views={t.views} />
              <Frequency value={t.dao} views={t.views} />
              <span
                className="exchange-mean"
                title={`估算换牌 ${format(t.estimatedExchanges)} 次 · ${format(t.exchangeSamples)} 个有效视角`}
              >
                {averageExchanges(t)?.toFixed(2) ?? '—'}
              </span>
              <span
                className="hand-mean"
                title={`手牌 ${format(t.handSize)} 张 · ${format(t.handSamples)} 个有效视角`}
              >
                {averageHand(t)?.toFixed(2) ?? '—'}
              </span>
            </button>
          ))}
        </div>
        <p>每轮以到达该轮的主视角为分母。突破多境仍计一个视角，仙命选择按首次记录的轮次统计。</p>
        <p>平均换牌按剩余次数和每轮自然补充量估算，包含换牌 0 次的对局。额外奖励可能使估算偏低。</p>
      </div>
      <div className="round-body">
        <div className="round-title">
          <h2 aria-live="polite">第 {round} 轮</h2>
          <span>
            {format(totals.views)} 个视角 · 轮胜率 {rateLabel(totals.wins / totals.views)}
          </span>
          <button className="deck-toggle" aria-pressed={decksOnly} onClick={() => setDecksOnly(!decksOnly)}>
            <Layers3 />
            {decksOnly ? '显示全部事件' : '只看卡组'}
          </button>
          <button
            className="outline"
            aria-label="上一轮"
            disabled={round === 1}
            onClick={() => change(round - 1)}
          >
            <ChevronLeft />
          </button>
          <button
            className="outline"
            aria-label="下一轮"
            disabled={round === rounds.length}
            onClick={() => change(round + 1)}
          >
            <ChevronRight />
          </button>
        </div>
        {!decksOnly && <Events key={hero + '-' + round} stats={current} round={round} />}
        <Battle detail={detail} filterLabel={filterLabel} hero={hero} stats={current} />
      </div>
    </div>
  )
}
