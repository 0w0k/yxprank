import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Search } from 'lucide-react'
import packed from '../../data/boards.json?raw'
import { cardInfo } from '../replay.ts'
import { cardName, character, realm } from '../catalog.ts'
import { GameIcon } from '../GameIcon.tsx'
import { format, percent, versionLabel } from './model.ts'
import { saveCsv } from './csv.ts'
import { groupBoards, unpackBoards, type Boards } from './boards.ts'
import './decks.css'

const payloads: Record<number, string> = JSON.parse(packed)
const pageSize = 5

function DeckCard({ id, exact }: { id: number; exact: boolean }) {
  const { level, realmId } = cardInfo(id)
  const tag = realmId ? realm(realmId) : level + '级'
  return (
    <div className="deck-card" title={`${cardName(id)} · #${id}${exact ? ' · ' + tag : ''}`}>
      <GameIcon kind="cards" id={id} />
      {exact && <b>{tag}</b>}
      <span>{cardName(id)}</span>
    </div>
  )
}

interface DeckProps {
  hero: number
  round: number
  version: string
  views: number
}

function DeckList({
  hero,
  data,
  round,
  version,
  views,
  exact,
  ignoreOrder,
}: DeckProps & {
  data: Boards
  exact: boolean
  ignoreOrder: boolean
}) {
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)
  const groups = useMemo(
    () => groupBoards(data, version, round, exact, ignoreOrder),
    [data, version, round, exact, ignoreOrder],
  )
  const matches = query.trim()
    ? groups.filter((g) =>
        g.cards.some((id) => cardName(id).includes(query.trim()) || String(id) === query.trim()),
      )
    : groups
  const pages = Math.ceil(matches.length / pageSize)
  function download() {
    const title = [
      versionLabel(version),
      character(hero),
      `第${round}轮`,
      exact ? '区分等级' : '合并等级',
      ignoreOrder ? '忽略牌序' : '按牌序',
    ]
    saveCsv(title.join('-'), [
      [
        '版本',
        '角色',
        '轮次',
        '等级',
        '牌序',
        '卡牌 ID',
        '卡牌名称',
        '出现次数',
        '本轮视角数',
        '占比',
        '胜场',
        '轮胜率',
      ],
      ...matches.map(({ cards, count, wins }) =>
        [
          ...title,
          cards.join(' / '),
          cards.map(cardName).join(' / '),
          count,
          views,
          count / views,
          wins,
          wins / count,
        ].map(String),
      ),
    ])
  }
  return (
    <>
      <div className="deck-tools">
        <label>
          <Search size={15} />
          <input
            aria-label="按上场牌筛选卡组"
            placeholder="输入牌名或 ID"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setPage(0)
            }}
          />
        </label>
        <small>
          {query.trim() && '匹配 ' + format(matches.length) + ' / '}共 {format(groups.length)} 套
        </small>
        <button className="deck-export" disabled={!matches.length} onClick={download}>
          卡组 CSV
        </button>
      </div>
      <div className="deck-columns">
        <span>{ignoreOrder ? '卡组构成' : '牌位顺序'}</span>
        <span>出现次数</span>
        <span>占本轮</span>
        <span>轮胜率</span>
      </div>
      {!matches.length && <p className="note">没有包含该牌的卡组</p>}
      {matches.slice(page * pageSize, (page + 1) * pageSize).map(({ cards, count, wins }) => (
        <div key={cards.join(',')} className="deck-record">
          <div className="board-slots">
            {cards.map((id, i) => (
              <DeckCard key={i} id={id} exact={exact} />
            ))}
          </div>
          <strong>{format(count)}</strong>
          <span title={count + ' / ' + views}>
            {count / views < 0.001 ? '<0.1%' : percent(count / views)}
          </span>
          <span title={wins + ' 胜 / ' + count + ' 轮'}>{percent(wins / count)}</span>
        </div>
      ))}
      {pages > 1 && (
        <div className="deck-pages">
          <button
            className="outline"
            aria-label="上一页卡组"
            disabled={!page}
            onClick={() => setPage(page - 1)}
          >
            <ChevronLeft />
          </button>
          {page + 1} / {pages}
          <button
            className="outline"
            aria-label="下一页卡组"
            disabled={page + 1 >= pages}
            onClick={() => setPage(page + 1)}
          >
            <ChevronRight />
          </button>
        </div>
      )}
    </>
  )
}

export function Decks(props: DeckProps) {
  const { hero, round, version, views } = props
  const [data, setData] = useState<Boards>()
  const [failed, setFailed] = useState(false)
  const [exact, setExact] = useState(false)
  const [ignoreOrder, setIgnoreOrder] = useState(false)
  useEffect(() => {
    let active = true
    unpackBoards(payloads[hero]!).then(
      (rows) => {
        if (active) setData(rows)
      },
      () => {
        if (active) setFailed(true)
      },
    )
    return () => {
      active = false
    }
  }, [hero])
  return (
    <div className="deck-stats">
      <div className="deck-tools">
        <strong>第 {round} 轮 · 完整卡组</strong>
        <label className="deck-order">
          <input type="checkbox" checked={ignoreOrder} onChange={(e) => setIgnoreOrder(e.target.checked)} />
          忽略牌序
        </label>
        <div className="switch">
          <button aria-pressed={!exact} onClick={() => setExact(false)}>
            合并等级
          </button>
          <button aria-pressed={exact} onClick={() => setExact(true)}>
            区分等级
          </button>
        </div>
      </div>
      <p>
        {ignoreOrder ? '相同组成合并，按卡牌 ID 排列' : '按上场顺序统计'}，保留重复牌和普通攻击。占比以本轮{' '}
        {format(views)} 个第一名视角为分母。
      </p>
      {data ? (
        <DeckList
          key={[version, round, exact, ignoreOrder].join(':')}
          {...props}
          data={data}
          exact={exact}
          ignoreOrder={ignoreOrder}
        />
      ) : (
        <p>{failed ? '无法解压卡组数据，请使用新版浏览器。' : '正在读取卡组…'}</p>
      )}
    </div>
  )
}
