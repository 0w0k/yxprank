import { copyFile, mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import names from '../data/names.json' with { type: 'json' }

const [atlas, avatars] = process.argv.slice(2)
if (!atlas || !avatars) throw new Error('用法：npm run art -- <图册目录> <角色头像目录>')

const { images } = JSON.parse(await readFile(join(atlas, 'cards.json'), 'utf8'))
await mkdir('public/art', { recursive: true })
for (const id of Object.keys(names.characters)) {
  await copyFile(join(avatars, `${id}-avatar.png`), `public/art/avatar-${id}.png`)
}

const ids = new Set([...Object.keys(names.cards), ...Object.values(names.relatedArt).map(String)])
for (const id of ids) {
  const art = images[`Card_${id}`]
  if (art) await copyFile(join(atlas, art.file), `public/art/card-${id}.png`)
}
