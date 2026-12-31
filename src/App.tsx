import { ArrowUpRight } from 'lucide-react'
import source from '../data/source.json'
import { Analysis } from './analysis/Analysis.tsx'
import { report } from './analysis/model.ts'

function Header() {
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
        弈仙牌入门助手
      </div>
      <span className="season" title={`seasonMec = ${source.seasonMec}`}>
        第 {source.season} 赛季<span> · 百家之道</span>
      </span>
      <a
        className="source"
        href={`${source.dataset}/tree/${report.revision}/archives`}
        target="_blank"
        rel="noreferrer"
      >
        数据来源
        <ArrowUpRight size={18} />
      </a>
    </header>
  )
}

export function App() {
  return (
    <>
      <Header />
      <Analysis />
    </>
  )
}
