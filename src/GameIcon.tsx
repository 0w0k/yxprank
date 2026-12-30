import { gameIcon, type IconKind } from './catalog.ts'

export function GameIcon({ kind, id }: { kind: IconKind; id: number }) {
  const { src, note } = gameIcon(kind, id)
  return src ? (
    <img className={`game-icon icon-${kind}`} src={src} alt="" title={note || undefined} loading="lazy" />
  ) : null
}
