import { useState } from 'react'
import { CalendarDays, Check, Clock3, CodeXml, Copy, Download, Layers3 } from 'lucide-react'
import { Avatar } from './Avatar.tsx'
import { career, character } from './catalog.ts'
import { dateTime, duration, type Replay } from './replay.ts'
import { Trend } from './Trend.tsx'
import { RoundDetail } from './RoundDetail.tsx'
import { Inspector } from './Inspector.tsx'

function download({ raw, game }: Replay) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([raw], { type: 'application/json' }))
  link.download = `${game.codeId}_p${game.battleRank}.json`
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

function CopyCode({ code }: { code: number }) {
  const [copied, setCopied] = useState(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(String(code))
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      window.prompt('请复制对局码', String(code))
    }
  }
  return (
    <button className="icon" title="复制对局码" aria-label={copied ? '已复制' : '复制对局码'} onClick={copy}>
      {copied ? <Check color="var(--jade)" /> : <Copy />}
    </button>
  )
}

function Match({ replay }: { replay: Replay }) {
  const { game, rounds } = replay
  const [index, setIndex] = useState(0)
  const [inspect, setInspect] = useState(false)
  const view = rounds[index]!
  return (
    <main>
      <div className="heading">
        <h1>
          对局 #{game.codeId} <CopyCode code={game.codeId} />
        </h1>
        <button className="outline raw" onClick={() => setInspect(true)}>
          <CodeXml />
          原始数据
        </button>
        <div className="meta">
          <span title="北京时间 UTC+8">
            <CalendarDays />
            {dateTime(game.beginTs)}
          </span>
          <span>
            <Clock3 />
            {duration(game)}
          </span>
          <span>
            <Layers3 />
            {game.round} 轮
          </span>
          <span>
            <CodeXml />v{game.version.split('.').map(Number).join('.')}
          </span>
        </div>
      </div>
      <Trend replay={replay} selected={index} onSelect={setIndex} />
      <RoundDetail
        view={view}
        previous={rounds[index - 1]}
        hasNext={index < rounds.length - 1}
        onPrevious={() => setIndex(index - 1)}
        onNext={() => setIndex(index + 1)}
      />
      {inspect && <Inspector replay={replay} index={index} close={() => setInspect(false)} />}
    </main>
  )
}

export function ReplayPage({ replays }: { replays: Replay[] }) {
  const [active, setActive] = useState(replays[0]!)
  return (
    <>
      <button className="outline export" onClick={() => download(active)}>
        <Download />
        导出 JSON
      </button>
      <div className="workspace">
        <aside>
          <h2>
            最新对局 <small>第一名 · 不限分数 · {replays.length} 局</small>
          </h2>
          <nav aria-label="最新对局">
            {replays.map((replay) => {
              const { game } = replay
              return (
                <button key={game.codeId} aria-pressed={active === replay} onClick={() => setActive(replay)}>
                  <Avatar id={game.charId} />
                  <span className="match-name">
                    <b>{character(game.charId)}</b> {career(game.career)}
                  </span>
                  <time>{dateTime(game.beginTs).slice(-8)}</time>
                  <span>#{game.codeId}</span>
                  <span>{game.round} 轮</span>
                </button>
              )
            })}
          </nav>
        </aside>
        <Match key={active.game.codeId} replay={active} />
      </div>
    </>
  )
}
