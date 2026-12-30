import { gameIcon, character } from './catalog.ts'

export function Avatar({ id }: { id: number }) {
  const { src } = gameIcon('avatar', id)
  return (
    <span className="avatar" aria-hidden="true">
      {src ? <img src={src} alt="" /> : character(id).slice(0, 1)}
    </span>
  )
}
