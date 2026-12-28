import { art, character } from './catalog.ts'

export function Avatar({ id }: { id: number }) {
  const src = art(`avatar-${id}.png`)
  return (
    <span className="avatar" aria-hidden="true">
      {src ? <img src={src} alt="" /> : character(id).slice(0, 1)}
    </span>
  )
}
