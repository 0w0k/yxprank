import { useState } from 'react'
import { ArrowLeft, ChevronDown, ChevronRight, CircleHelp, Download, Search } from 'lucide-react'
import { Avatar } from '../Avatar.tsx'
import { GameIcon } from '../GameIcon.tsx'
import { saveCsv } from './csv.ts'
import { cardName, character, talent, strategy, wiki } from '../catalog.ts'
import { dateTime } from '../replay.ts'
import { Comparison } from './Comparison.tsx'
import { Timeline } from './Timeline.tsx'
import { Hands } from './Hands.tsx'
import { handCsv, timelineCsv } from './timelineReport.ts'
import {
  all,
  categories,
  columns,
  format,
  percent,
  report,
  top,
  values,
  versionLabel,
  versions,
  type Category,
  type Hero,
} from './model.ts'
import { DetailFilters } from './Filters.tsx'
import type { Filters, Samples, Summary } from './samples.ts'
import { useDetail, filterLabel } from './useDetail.ts'
import './analysis.css'

const labels = {
  cards: cardName,
  talents: talent,
  strategies: strategy,
}

const help = {
  talents: '末轮持有率按该角色全部视角计算。首轮后新增指首轮未持有、末轮持有的视角数。',
  strategies: '选择率 = 选择次数 ÷ 提供次数。同一选择轮只统计一次。跳过选项按修道者区分。',
  cards:
    '统计已解锁牌位，合并同牌不同等级。同轮重复上场只计一轮，张次按实际数量计。末轮上场率按该角色全部视角计算。',
}

function auditSummary(data: typeof all) {
  const heroes = Object.values(data.heroes)
  const samples = heroes.reduce((n, h) => n + h.samples, 0)
  const rounds = heroes.reduce((n, h) => n + h.rounds, 0)
  return { samples, rounds }
}

function Scope({ data }: { data: typeof all }) {
  const { audit } = data
  const { samples, rounds } = auditSummary(data)
  return (
    <details className="scope">
      <summary>
        <span>
          全角色 · 仅天梯第一名视角 · {format(samples)} 局 · {format(rounds)} 轮
        </span>
        <span className="bias">包含第一名玩家输掉的轮次</span>
        <span>
          <CircleHelp size={16} />
          统计口径
          <ChevronDown size={16} />
        </span>
      </summary>
      <div>
        <p>
          仅统计天梯模式（gameMode = {report.gameMode}），开局天梯分 beginRankScore 严格大于 {report.threshold}。
        </p>
        <p>
          符合分数的 {format(audit.passing ?? 0)} 份文件中，排除身份不一致 {format(audit.identity ?? 0)}{' '}
          份、空记录 {format(audit.empty ?? 0)} 份、冲突 {format(audit.conflict ?? 0)} 份，并合并重复记录{' '}
          {format(audit.duplicates ?? 0)} 份。数据快照 {report.revision.slice(0, 10)}，每日北京时间 06:17
          计划更新，10:47 检查是否需要补跑。
        </p>
        <p>
          只提取归档中 p0 且 battleRank = 0 的主视角，按 UID
          核对每轮身份。轮胜率只描述最终第一名玩家在样本中的表现，不能推断全服胜率。
        </p>
        {wiki && (
          <p>
            图片和效果优先使用 <a href="https://sharpobject.github.io/yxp_wiki/zh/">弈仙牌 Wiki</a>
            （{wiki.revision.slice(0, 10)}），未匹配的条目使用本地资料。历史版本的效果可能不同。
          </p>
        )}
      </div>
    </details>
  )
}

function Highlight({ kind, id, rate }: { kind: Category; id: number; rate: number }) {
  return (
    <div className="highlight">
      <span>
        <GameIcon kind={kind} id={id} />
        {labels[kind](id)}
      </span>
      <small>{percent(rate)}</small>
      <div>
        <i style={{ width: percent(rate) }} />
      </div>
    </div>
  )
}

interface Selection {
  id: number
  category: Category | 'timeline' | 'hands'
}
interface HeroRow {
  id: number
  stats: Hero
}

function Overview({ heroes, open }: { heroes: HeroRow[]; open: (s: Selection) => void }) {
  return (
    <section className="panel">
      <div className="report-title">
        <h2>角色总览</h2>
        <small>按主视角数排序，点击角色或选项查看完整排名</small>
      </div>
      <div className="scroll-table">
        <table className="overview">
          <thead>
            <tr>
              <th>主视角角色</th>
              <th>视角数</th>
              <th>最常新增仙命</th>
              <th>选择次数最多 · 选择率</th>
              <th>最常末轮上场牌</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {heroes.map(({ id, stats }) => {
              const t = top(stats.talents, 4)
              const s = top(stats.strategies, 1)
              const c = top(stats.cards, 1, true)
              const go = (category: Category) => open({ id, category })
              return (
                <tr key={id} onClick={() => open({ id, category: 'timeline' })}>
                  <td>
                    <button className="hero-link">
                      <Avatar id={id} />
                      {character(id)}
                    </button>
                  </td>
                  <td>{format(stats.samples)}</td>
                  <td>
                    {t < 0 ? (
                      '—'
                    ) : (
                      <Highlight kind="talents" id={t} rate={stats.talents[t]![4]! / stats.samples} />
                    )}
                  </td>
                  <td>
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        go('strategies')
                      }}
                    >
                      {s < 0 ? (
                        '—'
                      ) : (
                        <Highlight
                          kind="strategies"
                          id={s}
                          rate={stats.strategies[s]![1]! / stats.strategies[s]![0]!}
                        />
                      )}
                    </button>
                  </td>
                  <td>
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        go('cards')
                      }}
                    >
                      {c < 0 ? (
                        '—'
                      ) : (
                        <Highlight kind="cards" id={c} rate={stats.cards[c]![1]! / stats.samples} />
                      )}
                    </button>
                  </td>
                  <td>
                    <ChevronRight size={18} />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="note">
        新增仙命按首轮没有、末轮持有的视角占比排序。上场牌按末轮覆盖率排序，总览略去普通攻击。百家之道按选择次数取首位，图条显示该项被提供时的选择率。
      </p>
    </section>
  )
}

const isRate = (title: string) => title.endsWith('率')
function exportCsv(
  heroes: HeroRow[],
  version: string,
  label: string,
  category?: Selection['category'],
  rounds?: Summary['rounds'],
) {
  const suffix = heroes.length === 1 ? character(heroes[0]!.id) : '全角色'
  const report = category === 'hands' ? handCsv : category === 'timeline' ? timelineCsv : undefined
  const rows = rounds && report ? report(heroes[0]!.id, version, rounds) : rankingCsv(heroes, version)
  const section = category === 'hands' ? '手牌' : category === 'timeline' ? '逐轮' : ''
  saveCsv([versionLabel(version), suffix, label, section].filter(Boolean).join('-'), rows)
}

function rankingCsv(heroes: HeroRow[], version: string) {
  const metrics = [...new Set(Object.values(columns).flat())]
  const rows = [['版本', '角色', '主视角数', '类别', 'ID', '名称', ...metrics]]
  for (const { id, stats } of heroes) {
    for (const category of Object.keys(categories) as Category[]) {
      for (const item of Object.keys(stats[category]).map(Number)) {
        const details = values(stats, category, item)
        const fields = metrics.map((m) => String(details[columns[category].indexOf(m)] ?? ''))
        rows.push([
          versionLabel(version),
          character(id),
          String(stats.samples),
          categories[category],
          String(item),
          labels[category](item),
          ...fields,
        ])
      }
    }
  }
  return rows
}

function Ranking({
  stats,
  category,
  samples,
  filters,
}: {
  stats: Hero
  category: Category
  samples?: Samples
  filters: Filters
}) {
  const [compare, setCompare] = useState(false)
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState({ index: category === 'strategies' ? 1 : 0, desc: true })
  const [limit, setLimit] = useState(25)
  const titles = columns[category]
  const items = Object.keys(stats[category])
    .map(Number)
    .map((id) => ({
      id,
      label: labels[category](id),
      data: values(stats, category, id),
    }))
    .filter((row) => (row.label + row.id).includes(query.trim()))
  const rows = items.sort(
    (a, b) =>
      (a.data[sort.index]! - b.data[sort.index]!) * (sort.desc ? -1 : 1) ||
      b.data[1]! - a.data[1]! ||
      a.id - b.id,
  )
  return (
    <>
      <div className="rank-tools">
        <small>{help[category]}</small>
        {samples && (
          <button
            className="outline compare-toggle"
            aria-pressed={compare}
            onClick={() => setCompare(!compare)}
          >
            {compare ? '返回明细' : '版本对比'}
          </button>
        )}
        <label>
          <Search size={17} />
          <input
            type="search"
            placeholder="搜索名称或 ID"
            aria-label="搜索名称或 ID"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setLimit(25)
            }}
          />
        </label>
      </div>
      {compare && samples ? (
        <Comparison stats={stats} filters={filters} samples={samples} category={category} items={items} />
      ) : (
        <div className="scroll-table">
          <table className="rank-table">
            <thead>
              <tr>
                <th>
                  {categories[category]} · {rows.length}
                </th>
                {titles.map((title, i) => (
                  <th
                    key={title}
                    aria-sort={sort.index === i ? (sort.desc ? 'descending' : 'ascending') : 'none'}
                  >
                    <button onClick={() => setSort({ index: i, desc: sort.index !== i || !sort.desc })}>
                      {title}
                      {sort.index === i && (
                        <ChevronDown size={15} style={{ transform: sort.desc ? '' : 'rotate(180deg)' }} />
                      )}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, limit).map(({ id, label, data }) => (
                <tr key={id}>
                  <td>
                    <GameIcon kind={category} id={id} />
                    {label}
                    <small>#{id}</small>
                  </td>
                  {data.map((n, i) => (
                    <td key={i}>
                      {i === 0 ? (
                        <span className="rate" style={{ backgroundSize: `${percent(n)} 100%` }}>
                          {percent(n)}
                        </span>
                      ) : isRate(titles[i]!) ? (
                        percent(n)
                      ) : (
                        format(n)
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!rows.length && <p className="note">没有匹配的项目</p>}
      {!compare && rows.length > limit && (
        <button className="outline more" onClick={() => setLimit(limit + 100)}>
          继续显示 · 剩余 {rows.length - limit} 项
        </button>
      )}
    </>
  )
}

export function Analysis() {
  const [version, setVersion] = useState('')
  const data = version ? report.versions[version]! : all
  const heroes = Object.entries(data.heroes)
    .map(([id, stats]) => ({ id: Number(id), stats }))
    .sort((a, b) => b.stats.samples - a.stats.samples)
  const [selected, setSelected] = useState<Selection | undefined>(() => ({
    id: heroes[0]!.id,
    category: 'timeline',
  }))
  const [filters, setFilters] = useState<Filters>({})
  const { detail, failed } = useDetail(selected?.id, version, filters)
  const stats = detail?.stats
  const label = filterLabel(filters)
  function open(next?: Selection) {
    setFilters({})
    setSelected(next)
    window.scrollTo(0, 0)
  }
  return (
    <main className="analysis">
      <div className="report-head">
        <div className="hero-choice">
          <h1>
            <label htmlFor="hero">选择你的角色</label>
          </h1>
          <div className="hero-picker">
            {selected && <Avatar id={selected.id} />}
            <select
              id="hero"
              value={selected?.id ?? ''}
              disabled={!heroes.length}
              onChange={(e) =>
                setSelected({ id: Number(e.target.value), category: selected?.category ?? 'timeline' })
              }
            >
              {!selected && (
                <option value="" disabled>
                  角色总览
                </option>
              )}
              {selected && !data.heroes[selected.id] && (
                <option value={selected.id}>{character(selected.id)}</option>
              )}
              {heroes.map(({ id }) => (
                <option key={id} value={id}>
                  {character(id)}
                </option>
              ))}
            </select>
            <ChevronDown size={18} aria-hidden="true" />
          </div>
        </div>
        <label className="version-picker">
          <select aria-label="选择版本" value={version} onChange={(event) => setVersion(event.target.value)}>
            {['', ...versions].map((key) => (
              <option key={key} value={key}>
                {versionLabel(key)}
              </option>
            ))}
          </select>
          <ChevronDown size={17} aria-hidden="true" />
        </label>
        <button
          className="outline export"
          disabled={!heroes.length || (!!selected && !stats?.samples)}
          onClick={() =>
            exportCsv(
              selected && stats ? [{ id: selected.id, stats }] : heroes,
              version,
              label,
              selected?.category,
              detail?.rounds,
            )
          }
        >
          <Download />
          {selected?.category === 'hands'
            ? '手牌 CSV'
            : selected?.category === 'timeline'
              ? '逐轮 CSV'
              : '导出 CSV'}
        </button>
      </div>
      {!heroes.length ? (
        <p>这个版本暂时没有满足条件的第一名视角。</p>
      ) : selected && (!detail || !stats) ? (
        <p className="note">
          {failed ? '无法读取角色数据，请刷新页面或使用新版浏览器。' : '正在读取角色数据…'}
        </p>
      ) : selected && detail && stats ? (
        <section className="panel">
          <div className="profile">
            <button className="outline" onClick={() => open()}>
              <ArrowLeft />
              角色总览
            </button>
            <span aria-live="polite">
              {label && '命中 '}
              {format(stats.samples)}
              {label && ' / ' + format(detail.source.length)} 个视角 · {format(stats.rounds)} 轮 · 样本轮胜率{' '}
              {stats.rounds ? percent(stats.wins / stats.rounds) : '—'}
            </span>
          </div>
          <DetailFilters filters={filters} source={detail.source} onChange={setFilters} />
          <div className="tabs">
            <button
              aria-pressed={selected.category === 'timeline'}
              onClick={() => setSelected({ ...selected, category: 'timeline' })}
            >
              逐轮事件
            </button>
            {(Object.keys(categories) as Category[]).map((key) => (
              <button
                key={key}
                aria-pressed={key === selected.category}
                onClick={() => setSelected({ ...selected, category: key })}
              >
                {categories[key]}
              </button>
            ))}
            <button
              aria-pressed={selected.category === 'hands'}
              onClick={() => setSelected({ ...selected, category: 'hands' })}
            >
              手牌统计
            </button>
          </div>
          {!stats.samples ? (
            <p className="note">当前条件下没有匹配的对局，请调整筛选或重置。</p>
          ) : selected.category === 'timeline' ? (
            <Timeline hero={selected.id} version={version} detail={detail} filterLabel={label} />
          ) : selected.category === 'hands' ? (
            <Hands rounds={detail.rounds} />
          ) : (
            <Ranking
              key={selected.category + version}
              stats={stats}
              samples={version ? undefined : detail.data}
              filters={filters}
              category={selected.category}
            />
          )}
        </section>
      ) : (
        <Overview heroes={heroes} open={open} />
      )}
      <footer className="report-footer">
        <p>
          百家之道 · 仅天梯 · 开局天梯分 &gt; {report.threshold}
          {heroes.length > 0 &&
            ` · ${dateTime(data.start).slice(0, 10)} 至 ${dateTime(data.end).slice(0, 10)}`}
        </p>
        <Scope data={data} />
      </footer>
    </main>
  )
}
