import { useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Star, PanelRightClose, PanelRightOpen } from 'lucide-react'
import { GameIcon } from '../GameIcon.tsx'
import { Avatar } from '../Avatar.tsx'
import { career, cardName, character, realm, strategy, talent } from '../catalog.ts'
import { useDetail } from '../analysis/useDetail.ts'
import { Events, Battle } from '../analysis/Timeline.tsx'
import { planRounds, roundHints } from './planning.ts'
import { MIN_OBSERVATIONS, rankOptions, scoreCards, scopes, type Match } from './priority.ts'
import '../style.css'
import '../analysis/analysis.css'
import './panel.css'

interface Host {
  postMessage: (data: unknown) => void
  addEventListener: (event: 'message', fn: (e: MessageEvent<Match>) => void) => void
}
const host = (window as Window & { chrome?: { webview?: Host } }).chrome?.webview
const panels = {
  strategy: ['百家之道', '选中 / 提供', 'strategies', strategy],
  talent: ['仙命', '选中 / 提供 · 按境界', 'talents', talent],
  dao: ['道韵', '选中 / 提供', 'cards', cardName],
  career: ['副职业', '选择 / 总视角', 'career', career],
} as const

function Live({ match }: { match: Match }) {
  const { hero, round, panel } = match
  const [compact, setCompact] = useState(false)
  const [tab, setTab] = useState('逐轮事件')
  // Reuse the aggregate across round changes and rerolls.
  const job = match.career > 0 && panel !== 'career' ? match.career : undefined
  const picks = match.strategies.join(',')
  const filters = useMemo(
    () => ({
      career: job,
      strategies: picks ? picks.split(',').map(Number) : [],
    }),
    [job, picks],
  )
  const { detail, failed } = useDetail(hero, filters)
  const current = detail?.rounds[round - 1]
  const pools = useMemo(() => scopes(match, detail?.games ?? [], detail?.source ?? []), [detail, job, picks])
  const plan = useMemo(() => planRounds(pools), [pools])
  const { peak, exchange, target, remaining, used } = roundHints(match, plan)
  const choices = useMemo(() => rankOptions(match, pools), [match, pools])
  const cards = useMemo(() => scoreCards(match, pools), [match, pools])
  const showOnce = (list: typeof cards) => [...new Map(list.map((c) => [c.base, c])).values()]
  const keep = showOnce(cards.filter((c) => c.keep))
  const swap = showOnce(cards.filter((c) => c.swap))
  const label = [
    filters.career ? career(filters.career) : '副职业待选',
    match.strategies.map(strategy).join(' 或 '),
  ]
    .filter(Boolean)
    .join(' · ')
  useEffect(() => {
    if (detail || failed)
      host?.postMessage({
        key: match.key,
        choices,
        cards: cards.map(({ id, score, low, keep, swap, lowest }) => ({
          id,
          score,
          low,
          keep,
          swap,
          lowest,
        })),
        peak: peak?.round,
        peakLow: peak && peak.total < MIN_OBSERVATIONS,
        target,
        remaining,
        exchangeLow: exchange && exchange.total < MIN_OBSERVATIONS,
      })
  }, [match, choices, cards, detail, failed, peak, exchange, target, remaining])
  useEffect(() => {
    // Some WebViews return a Promise from scrollTo. React expects only a cleanup function.
    window.scrollTo(0, 0)
  }, [hero, round, panel])
  function collapse() {
    setCompact(!compact)
    host?.postMessage({ compact: !compact })
  }
  if (compact)
    return (
      <button className="expand" onClick={collapse} aria-label="展开助手">
        <PanelRightOpen />第 {round} 轮
      </button>
    )
  const info = panel && panels[panel]
  return (
    <div className="live">
      <header>
        <div className="hero">
          <Avatar id={hero} />
          <div>
            <h1>{character(hero)}</h1>
            <span>{label}</span>
          </div>
          <strong>第 {round} 轮</strong>
          <button className="icon" aria-label="收起助手" title="收起助手" onClick={collapse}>
            <PanelRightClose />
          </button>
        </div>
        <small>天梯第一名 · 本轮匹配 {current?.totals.views ?? 0} 局 · 非全服胜率</small>
      </header>
      {info && detail && (
        <section className="priorities">
          <h2>
            {info[0]}优先级{' '}
            <small>{panel === 'talent' && !match.realm ? '选中 / 提供 · 按仙命 ID' : info[1]}</small>
          </h2>
          {panel === 'dao' && <small>自在随心为 1 分，其他牌按同场选中次数与它比较。</small>}
          {!choices.length && <p>等待候选项…</p>}
          {choices.map((c) => (
            <div className={c.star ? 'pick best' : 'pick'} key={c.id} data-id={c.id}>
              <b>{c.star ? <Star size={16} fill="currentColor" aria-label="最高" /> : c.rank || '—'}</b>
              <span>
                <GameIcon id={c.id} kind={info[2]} />
                {info[3](c.id)}
              </span>
              <small>
                {c.total ? c.count + ' / ' + c.total : '无记录'}
                <br />
                {c.total > 0 && c.scope}
              </small>
              <strong>
                {c.percent}
                <br />
                <small>{c.total > 0 && c.score + ' 分' + (c.low ? '*' : '')}</small>
              </strong>
            </div>
          ))}
        </section>
      )}
      {detail && (
        <section className="round-guide">
          {peak && (
            <p>
              <b>{realm(peak.level)}</b> · 第 {peak.round} 轮最常突破
              {peak.round > round
                ? '，还有 ' + (peak.round - round) + ' 轮'
                : peak.round === round
                  ? '，就在本轮'
                  : '，已过 ' + (round - peak.round) + ' 轮'}
              <small>
                {peak.count} / {peak.total} 次 · {peak.scope}
              </small>
            </p>
          )}
          {exchange && (
            <p>
              <b>本轮建议换 {target} 次</b> · 已换 {used} 次 · 建议再换 {remaining} 次
              <small>
                平均约 {(exchange.sum / exchange.total).toFixed(2)} 次 · {exchange.total} 局 ·{' '}
                {exchange.scope}
              </small>
            </p>
          )}
          {keep.length > 0 && (
            <p>
              <b>建议留牌</b> {keep.map((c) => cardName(c.id)).join('、')}
            </p>
          )}
          {swap.length > 0 && (
            <p className="swap">
              <b>低分可换</b> {swap.map((c) => cardName(c.id)).join('、')}
              {swap.some(
                (c) => c.held && c.held.total >= MIN_OBSERVATIONS && c.held.count * 2 >= c.held.total,
              ) && <small>有低分牌常留到下轮，换前请确认是否要留作针对牌。</small>}
            </p>
          )}
        </section>
      )}
      {detail && (choices.length > 0 || cards.length > 0) && (
        <small className="scope-note">
          样本不足 10 次时，依次参考同副职业、同角色。* 表示扩大后仍不足 10 次，不标星。
        </small>
      )}
      {detail && cards.length > 0 && (
        <details className="card-scores">
          <summary>手牌与上阵牌 · 上阵分</summary>
          <small>
            上阵分 = 本轮上阵局数 ÷ 截至本轮曾持有的局数 × 100。同名牌合并等级，每局只算一次。
            优先比较同轮同境界，样本不足时再合并境界。留牌建议也会考虑这张牌有多少局留到了本轮。
          </small>
          {cards.map((card) => (
            <div key={card.id} className="card-score">
              <span>
                {cardName(card.id)}
                {card.keep
                  ? card.lowest
                    ? ' · 低分留牌'
                    : ' · 留'
                  : card.swap
                    ? ' · 换?'
                    : card.lowest
                      ? ' · 低'
                      : ''}
              </span>
              <small>
                {card.total ? (
                  <>
                    {card.scope}
                    <br />
                    上阵 {card.count} · 仍有 {card.owned} · 曾有 {card.total}
                  </>
                ) : (
                  '无记录'
                )}
                {card.held && card.held.total > 0 && (
                  <>
                    <br />
                    仅在手后下轮保留 {card.held.count} / {card.held.total}
                  </>
                )}
              </small>
              <b>
                {card.score}
                {card.low && '*'}
              </b>
            </div>
          ))}
        </details>
      )}
      {!detail || !current ? (
        <p className="empty">
          {failed
            ? '缺少该角色的数据'
            : !detail
              ? '正在读取本地样本…'
              : '本轮没有符合筛选的对局，推荐项会单独标注参考范围。'}
        </p>
      ) : (
        <>
          <div className="views">
            {['逐轮事件', '卡组与手牌'].map((t) => (
              <button key={t} aria-pressed={t === tab} onClick={() => setTab(t)}>
                {t}
              </button>
            ))}
          </div>
          <div className="lifecycle" key={[hero, round, label].join('/')}>
            {tab === '逐轮事件' ? (
              <Events stats={current} round={round} />
            ) : (
              <Battle detail={detail} filterLabel={label} hero={hero} stats={current} />
            )}
          </div>
        </>
      )}
    </div>
  )
}
const root = createRoot(document.getElementById('root')!)
root.render(<p className="empty">等待对局</p>)
host?.addEventListener('message', ({ data }) => {
  root.render(data.hero ? <Live match={data} /> : <p className="empty">等待对局</p>)
})
host?.postMessage({ ready: true })
