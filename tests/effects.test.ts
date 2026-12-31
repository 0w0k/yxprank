import assert from 'node:assert/strict'
import test from 'node:test'
import effects from '../data/effects.json' with { type: 'json' }
import names from '../data/names.json' with { type: 'json' }

test('game effects cover the icon catalog and resolve template parameters', () => {
  for (const [ids, descriptions] of [
    [names.cards, effects.Card],
    [names.talents, effects.Talent],
    [names.strategies, effects.XianMoStrategy],
    [names.npcs, effects.npc],
  ] as [Record<string, string>, Record<string, string>][]) {
    for (const key of Object.keys(ids)) {
      assert.ok(descriptions[key], ids[key])
      assert.doesNotMatch(descriptions[key]!, /[{}]|KEYWORD_|TALENT_|<color/)
    }
  }
  for (const id of Object.values(effects.avatar)) assert.ok(id in effects.Talent)
  assert.equal(effects.Card[1000001], '6攻')
  assert.equal(effects.Card[1010001], '9攻')
  assert.match(effects.XianMoStrategy[31001], /第6轮.*前2格/)
  assert.match(effects.Talent[183], /加1.*体魄/)
})
