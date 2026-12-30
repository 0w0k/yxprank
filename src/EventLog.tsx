import { useEffect, useRef } from 'react'
import { GameIcon } from './GameIcon.tsx'
import { cardName, character, npc, realm, strategy, talent } from './catalog.ts'
import { roundEvents, type Replay, type RoundEvents } from './replay.ts'
import './events.css'

function Changes({ events, opening, final }: { events: RoundEvents; opening: boolean; final: boolean }) {
  const { levels, talents, gained, lost, visitors, strategies, dao, suanNi, card } = events
  const other = gained.filter((id) => !talents.some((t) => t.selected === id))
  return (
    <span className="changes">
      {levels.length > 0 && (
        <b>
          {opening ? '开局' : '突破'} · {levels.map(realm).join(' → ')}
        </b>
      )}
      {other.map((id) => (
        <span key={id}>
          <GameIcon kind="talents" id={id} />
          {opening ? '初始' : '新增'}仙命 · {talent(id)}
        </span>
      ))}
      {lost.map((id) => (
        <span key={id}>
          <GameIcon kind="talents" id={id} />
          失去 · {talent(id)}
        </span>
      ))}
      {talents.map(({ id, selected }) => (
        <span key={id}>
          <GameIcon kind="talents" id={selected} />
          {realm(id)}仙命 · {talent(selected)}
        </span>
      ))}
      {visitors.map((v) => (
        <em key={v.id}>
          <GameIcon kind="npc" id={v.id} />
          {npc(v.id)}来访
        </em>
      ))}
      {strategies.map((s) => (
        <em key={s.id}>
          <GameIcon kind="strategies" id={s.selected} />
          百家之道 · {strategy(s.selected)}
        </em>
      ))}
      {suanNi && (
        <em>
          <GameIcon kind="strategies" id={suanNi.selected} />
          狻猊 · {strategy(suanNi.selected)}
        </em>
      )}
      {dao.map((d) => (
        <i key={d.id}>
          <GameIcon kind="cards" id={d.selected} />
          道韵 · {cardName(d.selected)}
        </i>
      ))}
      {card && (
        <i>
          <GameIcon kind="cards" id={card.selected} />
          选牌 · {cardName(card.selected)}
        </i>
      )}
      {events.slots && <i>牌位开放至 {events.slots} 格</i>}
      {final && <b>终局</b>}
    </span>
  )
}

export function EventLog({
  rounds,
  selected,
  onSelect,
}: {
  rounds: Replay['rounds']
  selected: number
  onSelect: (index: number) => void
}) {
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const box = list.current!
    const row = box.children[selected] as HTMLElement
    if (row.offsetTop < box.scrollTop) box.scrollTop = row.offsetTop
    if (row.offsetTop + row.offsetHeight > box.scrollTop + box.clientHeight)
      box.scrollTop = row.offsetTop + row.offsetHeight - box.clientHeight
  }, [selected])

  return (
    <>
      <div className="log-head">
        <span>轮次</span>
        <span>修为</span>
        <span>主视角事件</span>
        <span>对战</span>
        <span>命元</span>
      </div>
      <div className="event-log" ref={list}>
        {rounds.map((view, i) => {
          const { round, opponent, self, won } = view
          const { life, lastRoundData } = self.publicData
          return (
            <button key={round.round} aria-pressed={i === selected} onClick={() => onSelect(i)}>
              <strong>第 {round.round} 轮</strong>
              <span>{self.publicData.exp}</span>
              <Changes
                events={roundEvents(view, rounds[i - 1])}
                opening={!i}
                final={i === rounds.length - 1}
              />
              <span>
                {character(opponent.publicData.characterId)}{' '}
                <b className={won ? 'win' : 'loss'}>{won ? '胜' : '负'}</b>
              </span>
              <span>
                {lastRoundData.life} → {life}
              </span>
            </button>
          )
        })}
      </div>
    </>
  )
}
