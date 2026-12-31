import { useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { gameIcon, type IconKind } from './catalog.ts'
import { effect } from './effects.ts'

interface IconProps {
  kind: IconKind
  id: number
  exact?: boolean
}

export function GameIcon({ kind, id, exact = false }: IconProps) {
  const { src, note } = gameIcon(kind, id)
  const [anchor, setAnchor] = useState<HTMLImageElement | null>(null)
  const tooltip = useRef<HTMLDivElement>(null)
  const descriptionId = useId()
  useLayoutEffect(() => {
    const box = tooltip.current
    if (!anchor || !box) return
    const rect = anchor.getBoundingClientRect()
    const { offsetWidth: w, offsetHeight: h } = box
    const below = rect.bottom + 10
    const top = below + h > innerHeight - 8 ? rect.top - h - 10 : below
    box.style.left = Math.max(8, Math.min(innerWidth - w - 8, rect.left + (rect.width - w) / 2)) + 'px'
    box.style.top = Math.max(8, Math.min(innerHeight - h - 8, top)) + 'px'
    const hide = () => setAnchor(null)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') hide()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('scroll', hide, true)
    window.addEventListener('resize', hide)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', hide, true)
      window.removeEventListener('resize', hide)
    }
  }, [anchor, kind, id, exact])
  if (!src) return null
  const info = anchor && effect(kind, id, exact)
  return (
    <>
      <img
        className={'game-icon icon-' + kind}
        src={src}
        alt=""
        title=""
        loading="lazy"
        tabIndex={0}
        aria-label={effect(kind, id, true).title}
        aria-describedby={anchor ? descriptionId : undefined}
        onMouseEnter={(e) => setAnchor(e.currentTarget)}
        onMouseLeave={() => setAnchor(null)}
        onFocus={(e) => setAnchor(e.currentTarget)}
        onBlur={() => setAnchor(null)}
      />
      {info &&
        createPortal(
          <div ref={tooltip} role="tooltip" id={descriptionId} className="effect-tip">
            <strong>{info.title}</strong>
            <small>
              {info.subtitle} · #{id}
            </small>
            <div>{info.text || '当前配置未收录效果'}</div>
            {note && <small>{note}</small>}
          </div>,
          document.body,
        )}
    </>
  )
}
