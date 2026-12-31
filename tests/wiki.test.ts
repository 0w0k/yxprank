import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'
import type { wiki } from '../src/catalog.ts'

const index = '.cache/wiki.json'
test('Wiki overlay preserves level, realm and strategy IDs and ships local WebP files', {
  skip: !existsSync(index) && !process.env.GITHUB_ACTIONS,
}, () => {
  const data: NonNullable<typeof wiki> = JSON.parse(readFileSync(index, 'utf8'))
  assert.match(data.revision, /^[a-f0-9]{40}$/)
  assert.equal(data.names.cards[1000001], '云剑•探云')
  assert.notEqual(data.effects.Card[1000001], data.effects.Card[1010001])
  assert.equal(data.names.talents[10001], '锻体')
  assert.notEqual(data.effects.Talent[1], data.effects.Talent[10001])
  assert.equal(data.names.strategies[31001], '剑狂流转')
  assert.equal(data.effects.visitors[31001], 31)
  assert.match(data.effects.XianMoStrategy[31001]!, /狂剑/)
  for (const key of ['cards-1000001', 'talents-1', 'strategies-31001', 'avatar-1000001', 'career-1']) {
    assert.ok(data.icons[key], key)
  }
  for (const file of new Set(Object.values(data.icons))) {
    assert.match(file, /^[0-9a-f]{24}\.webp$/)
    assert.ok(existsSync('public/wiki/' + file), file)
  }
})

