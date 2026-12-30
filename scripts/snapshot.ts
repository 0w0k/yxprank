import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { mkdir, writeFile } from 'node:fs/promises'
import { Parser } from 'tar'
import source from '../data/source.json' with { type: 'json' }

type Perspective = {
  codeId: number
  beginTs: number
  seasonMec: number
  battleRank: number
  raw: Buffer
}

async function readArchive(path: string, sha256: string) {
  const url = `${source.dataset}/resolve/${source.revision}/${path}`
  const response = await fetch(url, { signal: AbortSignal.timeout(60_000) })
  if (!response.ok) throw new Error(`${response.status} ${url}`)
  const bytes = Buffer.from(await response.arrayBuffer())
  assert.equal(createHash('sha256').update(bytes).digest('hex'), sha256, path)

  const views: Perspective[] = []
  const parser = new Parser({ zstd: true, strict: true })
  parser.on('entry', entry => {
    const match = entry.path.match(/\/(\d+)_p(\d+)\.json$/)
    if (!match || match[2] !== '0') return entry.resume()
    const chunks: Buffer[] = []
    entry.on('data', (chunk: Buffer) => chunks.push(chunk))
    entry.on('end', () => {
      const raw = Buffer.concat(chunks)
      const { codeId, beginTs, seasonMec, battleRank } = JSON.parse(raw.toString()).data
      if (battleRank !== 0) return
      assert.equal(codeId, Number(match[1]))
      assert.ok(Number.isSafeInteger(beginTs))
      views.push({ codeId, beginTs, seasonMec, battleRank, raw })
    })
  })
  const finished = once(parser, 'end')
  parser.end(bytes)
  await finished
  return views
}

const archives = await Promise.all(Object.entries(source.archives).map(([path, hash]) => readArchive(path, hash)))
const views = archives.flat()
assert.equal(Math.max(...views.map(view => view.seasonMec)), source.seasonMec)

// Only the first-place file of each game can enter the snapshot.
const season = views.filter(view => view.seasonMec === source.seasonMec)
season.sort((a, b) => b.beginTs - a.beginTs || b.codeId - a.codeId)
const latest = [...new Set(season.map(view => view.codeId))].slice(0, 10)
const selected = season.filter(view => latest.includes(view.codeId))
assert.equal(latest.length, 10)
assert.equal(selected.length, 10, 'The pinned sample should have exactly one perspective per game')
await mkdir('data/replays', { recursive: true })
for (const { codeId, battleRank, raw } of selected) {
  const file = `data/replays/${codeId}_p${battleRank}.json`
  await writeFile(file, raw)
  console.log(file)
}
