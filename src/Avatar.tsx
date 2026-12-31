import { gameIcon, character } from './catalog.ts'
import { GameIcon } from './GameIcon.tsx'

export function Avatar({ id }: { id: number }) {
  const { src } = gameIcon('avatar', id)
  return (
    <span className="avatar">
      {src ? <GameIcon kind="avatar" id={id} /> : character(id).slice(0, 1)}
    </span>
  )
}
