import { useEffect, useState } from 'react'
import { Analysis } from './analysis/Analysis.tsx'
import { report } from './analysis/model.ts'
import { ArrowUpRight, CalendarDays, Check, Clock3, CodeXml, Copy, Download, Layers3 } from 'lucide-react'
import source from '../data/source.json'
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

function Header({ replay, analysis }: { replay: Replay; analysis: boolean }) {
  return (
    <header className="bar">
      <div className="brand">
        <svg
          aria-hidden="true"
          width="44"
          height="42"
          viewBox="0 0 44 42"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
        >
          <rect x="4" y="10" width="16" height="27" rx="3" transform="rotate(-14 12 24)" />
          <rect x="13" y="4" width="17" height="29" rx="3" fill="white" transform="rotate(5 21 18)" />
          <rect x="24" y="8" width="16" height="28" rx="3" fill="white" transform="rotate(19 32 22)" />
        </svg>
        弈仙复盘
      </div>
      <span className="season" title={`seasonMec = ${source.seasonMec}`}>
        第 {source.season} 赛季<span> · 百家之道</span>
      </span>
      <div className="sections">
        <a href="#replays" aria-current={!analysis ? 'page' : undefined}>
          单局复盘
        </a>
        <a href="#analysis" aria-current={analysis ? 'page' : undefined}>
          角色分析
        </a>
      </div>
      <a
        className="source"
        href={`${source.dataset}/tree/${analysis ? report.revision : source.revision}/archives/35`}
        target="_blank"
        rel="noreferrer"
      >
        数据来源
        <ArrowUpRight size={18} />
      </a>
      {!analysis && (
        <button className="outline export" onClick={() => download(replay)} aria-label="导出 JSON">
          <Download />
          <span>导出 JSON</span>
        </button>
      )}
    </header>
  )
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

export function App({ replays }: { replays: Replay[] }) {
  const [active, setActive] = useState(replays[0]!)
  const [analysis, setAnalysis] = useState(location.hash === '#analysis')
  useEffect(() => {
    const change = () => setAnalysis(location.hash === '#analysis')
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  useEffect(() => {
    document.title = analysis ? '弈仙复盘 · 角色分析' : '弈仙复盘 · 最新 10 局'
    window.scrollTo(0, 0)
  }, [analysis])
  return (
    <>
      <Header replay={active} analysis={analysis} />
      {analysis ? (
        <Analysis />
      ) : (
        <div className="workspace">
          <aside>
            <h2>
              最新对局 <small>{replays.length} 局</small>
            </h2>
            <nav aria-label="最新对局">
              {replays.map((replay) => {
                const { game } = replay
                return (
                  <button
                    key={game.codeId}
                    aria-pressed={active === replay}
                    onClick={() => setActive(replay)}
                  >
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
      )}
    </>
  )
}
