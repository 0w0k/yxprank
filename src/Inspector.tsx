import { useEffect, useRef, useState } from 'react'
import { Search, X } from 'lucide-react'
import type { Replay } from './replay.ts'

function branch(value: unknown): value is object {
  return value !== null && typeof value === 'object' && Object.keys(value).length !== 0
}

function Field({ name, value }: { name: string; value: unknown }) {
  const [open, setOpen] = useState(name === 'data')
  if (!branch(value))
    return (
      <div className="leaf">
        <code>{name}</code>
        <samp>{JSON.stringify(value)}</samp>
      </div>
    )
  const entries = Object.entries(value)
  return (
    <details open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>
        {name} <small>{Array.isArray(value) ? `[${entries.length}]` : `{${entries.length}}`}</small>
      </summary>
      {open &&
        entries.map(([key, item]) => (
          <Field key={key} name={name === 'roundStats' ? `[${key}] 第 ${item.round} 轮` : key} value={item} />
        ))}
    </details>
  )
}

function search(value: unknown, query: string) {
  const result: { path: string; value: unknown }[] = []
  function visit(item: unknown, path: string) {
    if (branch(item)) {
      for (const [key, child] of Object.entries(item)) {
        visit(child, Array.isArray(item) ? `${path}[${key}]` : `${path}.${key}`)
      }
    } else if (`${path} ${JSON.stringify(item)}`.toLowerCase().includes(query)) {
      result.push({ path, value: item })
    }
  }
  visit(value, '$')
  return result
}

interface Props {
  replay: Replay
  index: number
  close: () => void
}

export function Inspector({ replay, index, close }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [full, setFull] = useState(true)
  const [filter, setFilter] = useState('')
  const [limit, setLimit] = useState(100)
  const target = full ? replay.payload : replay.rounds[index]!.round
  const query = filter.trim().toLowerCase()
  const matches = query ? search(target, query) : null

  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  return (
    <dialog
      ref={dialog}
      onClose={close}
      aria-label="原始数据"
      onClick={(event) => {
        if (event.target === dialog.current) dialog.current.close()
      }}
    >
      <div className="inspector">
        <div className="panel-heading">
          <h2>原始数据 · #{replay.game.codeId}</h2>
          <button className="icon" onClick={() => dialog.current?.close()} aria-label="关闭">
            <X />
          </button>
        </div>
        <div className="tools">
          <div className="switch">
            <button aria-pressed={full} onClick={() => setFull(true)}>
              整局
            </button>
            <button aria-pressed={!full} onClick={() => setFull(false)}>
              第 {index + 1} 轮
            </button>
          </div>
          <label>
            <Search size={18} />
            <input
              type="search"
              placeholder="搜索字段、路径或值"
              aria-label="搜索原始数据"
              value={filter}
              onChange={(event) => {
                setFilter(event.target.value)
                setLimit(100)
              }}
            />
          </label>
        </div>
        <div className="tree" key={String(full) + query}>
          {matches ? (
            <>
              <p className="note">找到 {matches.length} 个字段</p>
              {matches.slice(0, limit).map((item) => (
                <Field key={item.path} name={item.path} value={item.value} />
              ))}
              {limit < matches.length && (
                <button className="outline" onClick={() => setLimit(limit + 100)}>
                  显示更多
                </button>
              )}
            </>
          ) : (
            Object.entries(target).map(([key, value]) => <Field key={key} name={key} value={value} />)
          )}
        </div>
      </div>
    </dialog>
  )
}
