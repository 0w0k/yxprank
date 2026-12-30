import { useState, type CSSProperties } from 'react'
import { ListOrdered, TrendingUp, Trophy } from 'lucide-react'
import { EventLog } from './EventLog.tsx'
import { Avatar } from './Avatar.tsx'
import { GameIcon } from './GameIcon.tsx'
import { character, career, sect } from './catalog.ts'
import { score, type Replay } from './replay.ts'

interface Props {
  replay: Replay
  selected: number
  onSelect: (index: number) => void
}

const metrics = { life: '命元', exp: '修为' } as const

function Summary({ game, rounds }: Replay) {
  const wins = rounds.filter((r) => r.won).length
  const rating = score(game)
  return (
    <div className="summary">
      <Avatar id={game.charId} />
      <strong>{character(game.charId)}</strong>
      <span>
        · {sect(rounds[0]!.self.publicData.sect)} · <GameIcon kind="career" id={game.career} />
        {career(game.career)}
      </span>
      <span className="place">
        <Trophy size={21} />
        <b>第 {game.battleRank + 1} 名</b>
      </span>
      <span className="record">
        <b className="win">{wins}胜</b>
        <b className="loss">{rounds.length - wins}负</b>
        <span className="rating">
          {rating.label} <b>{rating.start}</b>
          <span className={rating.change >= 0 ? 'win' : 'loss'}>
            {rating.change > 0 ? '+' : ''}
            {rating.change}
          </span>
        </span>
      </span>
    </div>
  )
}

export function Trend({ replay, selected, onSelect }: Props) {
  const [metric, setMetric] = useState<keyof typeof metrics | 'events'>('events')
  const events = metric === 'events'
  return (
    <section className="panel trend" aria-label="主视角进程">
      <div className="panel-heading">
        <h2>
          {events ? (
            <>
              <ListOrdered />
              逐轮事件
            </>
          ) : (
            <>
              <TrendingUp />
              {metrics[metric]}走势
            </>
          )}
        </h2>
        <div className="switch">
          {(['events', 'life', 'exp'] as const).map((key) => (
            <button key={key} aria-pressed={metric === key} onClick={() => setMetric(key)}>
              {key === 'events' ? '事件' : metrics[key]}
            </button>
          ))}
        </div>
      </div>
      <Summary {...replay} />
      {events ? (
        <EventLog rounds={replay.rounds} selected={selected} onSelect={onSelect} />
      ) : (
        <Chart replay={replay} selected={selected} onSelect={onSelect} metric={metric} />
      )}
    </section>
  )
}

function Chart({ replay, selected, onSelect, metric }: Props & { metric: keyof typeof metrics }) {
  const { rounds } = replay
  const values = rounds.map((r) => r.self.publicData[metric])
  const step = Math.max(20, Math.ceil(Math.max(...values) / 50) * 10)
  const maximum = step * 5
  const y = (value: number) => 100 - (value / maximum) * 100
  const x = (index: number) => ((index + 0.5) * 100) / values.length
  const points = values.map((value, i) => `${x(i)},${y(value)}`).join(' ')

  return (
    <div className="chart">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <div className="guide" key={i} style={{ top: `${i * 20}%` }}>
          <span>{maximum - i * step}</span>
        </div>
      ))}
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="fill" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#70c7ac" stopOpacity=".47" />
            <stop offset="100%" stopColor="#70c7ac" stopOpacity=".025" />
          </linearGradient>
        </defs>
        <polygon fill="url(#fill)" points={`${x(0)},100 ${points} ${x(values.length - 1)},100`} />
        <polyline
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
          fill="none"
          points={points}
        />
      </svg>
      <div className="points" style={{ '--columns': Math.ceil(rounds.length / 2) } as CSSProperties}>
        {rounds.map(({ round, opponent, won }, i) => {
          const value = values[i]!
          const text = `第 ${round.round} 轮 · 对阵${character(opponent.publicData.characterId)} · ${won ? '胜' : '负'} · ${metrics[metric]} ${value}`
          return (
            <button
              key={round.round}
              aria-pressed={selected === i}
              className={won ? 'won' : 'lost'}
              style={{ '--x': `${x(i)}%` } as CSSProperties}
              title={text}
              aria-label={text}
              onClick={() => onSelect(i)}
            >
              <span className="dot" style={{ top: `${y(value)}%` }}>
                <b className={y(value) < 22 ? 'below' : ''}>{value}</b>
              </span>
              <span className="number">{round.round}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
