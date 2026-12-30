import { useState } from 'react'
import { ChevronLeft, ChevronRight, LockKeyhole, Star } from 'lucide-react'
import { Avatar } from './Avatar.tsx'
import { GameIcon } from './GameIcon.tsx'
import type { IconKind } from './catalog.ts'
import { cardArt, cardName, career, character, npc, realm, sect, strategy, talent } from './catalog.ts'
import {
  cardInfo,
  roundEvents,
  slots,
  type Choice,
  type Player,
  type RoundEvents,
  type View,
} from './replay.ts'

function Card({ id, position }: { id: number | null; position: number }) {
  if (id === null)
    return (
      <div className="slot">
        <div className="picture locked">
          <LockKeyhole size={17} />
        </div>
        <span>未解锁</span>
      </div>
    )

  const { level, realmId } = cardInfo(id)
  const { src, note } = cardArt(id)
  const name = cardName(id)
  const title = `第 ${position} 位 · ${name} · ${level} 级 · ID ${id}${note ? ' · ' + note : ''}`
  return (
    <div className="slot" title={title} tabIndex={0} aria-label={title}>
      <div className="picture">
        {src ? <img src={src} alt="" /> : <strong>{name}</strong>}
        {realmId && <small className="card-realm">{realm(realmId)}</small>}
        <span className="stars" aria-label={`${level} 级`}>
          {Array.from({ length: level }, (_, i) => (
            <Star key={i} size={14} fill="currentColor" />
          ))}
        </span>
      </div>
      <span>{name}</span>
      <small className="card-id">#{id}</small>
    </div>
  )
}

function Lineup({ player, view }: { player: Player; view: View }) {
  const { publicData: p, privateData: hand } = player
  const won = view.round.winerId === p.uid
  return (
    <div className="lineup">
      <div className="identity">
        <Avatar id={p.characterId} />
        <div>
          <strong>
            {character(p.characterId)}
            <small className={won ? 'won' : 'lost'}>{won ? '胜' : '负'}</small>
          </strong>
          <span>
            {realm(p.level)} · 修为 {p.exp}
          </span>
          <span>
            命元 {p.life} · {view.round.firstPlayerId === p.uid ? '先手' : '后手'}
          </span>
        </div>
      </div>
      <div className="deck">
        {slots(hand).map((id, i) => (
          <Card key={i} id={id} position={i + 1} />
        ))}
        <div className="hand">
          <b>手牌</b>
          {hand.handCards.length === 0
            ? '无'
            : hand.handCards.map((id, i) => {
                const { level, realmId } = cardInfo(id)
                return (
                  <span key={i} title={`ID ${id}`}>
                    <GameIcon kind="cards" id={id} />
                    {cardName(id)}
                    <sup>
                      {realmId && realm(realmId)}
                      {level}级
                    </sup>
                  </span>
                )
              })}
        </div>
      </div>
    </div>
  )
}

type Label = (id: number) => string

const roundLabel = (id: number) => `第 ${id} 轮`

function Picks({
  entries,
  kind,
  label,
  heading = roundLabel,
}: {
  entries: Choice[]
  kind: IconKind
  label: Label
  heading?: Label
}) {
  if (!entries.length) return <p className="muted">暂无选择记录</p>
  return entries.map(({ id, pendings, selected }, i) => (
    <div className="choices" key={i}>
      <small>{heading(id)}</small>
      <div>
        {pendings.map((item, j) => (
          <span key={j} title={`ID ${item}`} className={item === selected ? 'picked' : undefined}>
            <GameIcon kind={kind} id={item} />
            {label(item)}
          </span>
        ))}
        {!pendings.includes(selected) && (
          <span className="picked" title={`独立记录的选中值 · ID ${selected}`}>
            <GameIcon kind={kind} id={selected} />
            已选 {label(selected)}
          </span>
        )}
      </div>
    </div>
  ))
}

function Decisions({ player, events, number }: { player: Player; events?: RoundEvents; number: number }) {
  const { publicData: p, privateData: hand } = player
  const special = hand.xianMoData
  const visitors = events?.visitors ?? special.npcDisplayDatas.filter((v) => v.round <= number)
  const suanNiSelectionData = events ? events.suanNi : special.suanNiSelectionData
  const choice = events ? events.card : hand.cardSelectionData
  return (
    <>
      <h4>持有仙命</h4>
      <div className="talents">
        {p.talents.map((id, i) => (
          <span key={i} title={`ID ${id}`}>
            <GameIcon kind="talents" id={id} />
            {talent(id)}
          </span>
        ))}
      </div>
      <h4>{events ? '本轮百家之道' : '截至本轮的百家之道'}</h4>
      <p className="note">
        {visitors.map((item) => (
          <span key={item.round}>
            <GameIcon kind="npc" id={item.id} />
            {roundLabel(item.round)} {npc(item.id)}{' '}
          </span>
        ))}
      </p>
      <Picks kind="strategies" entries={events?.strategies ?? special.strategies} label={strategy} />
      {suanNiSelectionData && (
        <>
          <h4>狻猊选择</h4>
          <Picks kind="strategies" entries={[suanNiSelectionData]} label={strategy} />
        </>
      )}
      <h4>仙命选择</h4>
      <Picks
        kind="talents"
        entries={events?.talents ?? hand.talentSelectionDatas}
        label={talent}
        heading={realm}
      />
      <h4>道韵选择</h4>
      <Picks kind="cards" entries={events?.dao ?? hand.daoYunSelectionDatas} label={cardName} />
      {choice && (
        <>
          <h4>卡牌选择</h4>
          <Picks
            kind="cards"
            entries={[{ id: 0, pendings: choice.group.cardIds, selected: choice.selected }]}
            label={cardName}
            heading={() => '选牌'}
          />
        </>
      )}
    </>
  )
}

function Attributes({ player }: { player: Player }) {
  const { publicData: p, privateData: hand } = player
  const stats = {
    玩家: p.username,
    门派: sect(p.sect),
    副职: career(p.career),
    境界: realm(p.level),
    命元: `${p.lastRoundData.life} → ${p.life}`,
    修为: p.exp,
    额外生命上限: p.extraMaxHp,
    累计战绩: `${p.winRoundCount} 胜 ${p.loseRoundCount} 负`,
    已开牌位: hand.unlockGrids,
    换牌机会: hand.replaceCardChance,
    换牌上限: hand.replaceCardChanceLimit,
    气运: hand.qiYun,
  }
  return (
    <>
      <dl>
        {Object.entries(stats).map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <h4>牌库计数</h4>
      <dl>
        {Object.entries(hand.deckCardCount).map(([id, count]) => (
          <div key={id} title={`ID ${id}`}>
            <dt>
              <GameIcon kind="cards" id={Number(id)} />
              {cardName(Number(id))}
            </dt>
            <dd>{count}</dd>
          </div>
        ))}
      </dl>
    </>
  )
}

interface Props {
  view: View
  previous?: View
  hasNext: boolean
  onPrevious: () => void
  onNext: () => void
}

const tabs = ['对战阵容', '仙命与机缘', '双方属性'] as const

export function RoundDetail({ view, previous, hasNext, onPrevious, onNext }: Props) {
  const [tab, setTab] = useState<(typeof tabs)[number]>(tabs[0])
  const { round, self, opponent } = view
  const players = [self, opponent]
  return (
    <section className="panel detail">
      <div className="panel-heading">
        <h2 aria-live="polite">第 {round.round} 轮</h2>
        <span>
          {round.huiHeCount} 回合 · {round.battleTime} 秒
        </span>
        <button className="outline" aria-label="上一轮" onClick={onPrevious} disabled={round.round === 1}>
          <ChevronLeft />
        </button>
        <button className="outline" aria-label="下一轮" onClick={onNext} disabled={!hasNext}>
          <ChevronRight />
        </button>
      </div>
      <div className="tabs">
        {tabs.map((label) => (
          <button key={label} aria-pressed={label === tab} onClick={() => setTab(label)}>
            {label}
          </button>
        ))}
      </div>
      {tab === tabs[0] ? (
        players.map((player) => <Lineup key={player.publicData.uid} player={player} view={view} />)
      ) : (
        <>
          <p className="note">
            {tab === tabs[1]
              ? '主视角仅列本轮选择。对手仅有相遇时的快照，展示截至本轮的记录。绿色为已选项。'
              : `原始战斗差值　hpDelta  ${round.hpDelta}　·　lifeDamage  ${round.lifeDamage}`}
          </p>
          <div className="compare">
            {players.map((player) => (
              <div key={player.publicData.uid}>
                <h3>
                  <Avatar id={player.publicData.characterId} />
                  {character(player.publicData.characterId)}
                  <small>
                    {player === self ? '主视角' : '对手'} · {player.publicData.uid}
                  </small>
                </h3>
                {tab === tabs[1] ? (
                  <Decisions
                    player={player}
                    number={round.round}
                    events={player === self ? roundEvents(view, previous) : undefined}
                  />
                ) : (
                  <Attributes player={player} />
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  )
}
