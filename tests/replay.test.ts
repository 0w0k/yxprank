import { readFileSync, readdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import { cardInfo, dateTime, parseReplay, perspective, roundEvents, score, slots } from '../src/replay.ts'

const replays = readdirSync('data/replays')
  .map((name) => parseReplay(readFileSync(`data/replays/${name}`, 'utf8')))
  .sort((a, b) => b.game.beginTs - a.game.beginTs)

test('daily sample contains ten distinct recent first-place games in descending order', () => {
  const recent = (JSON.parse(readFileSync('data/recent.json', 'utf8')) as string[]).map(parseReplay)
  assert.equal(recent.length, 10)
  assert.equal(new Set(recent.map((r) => r.game.codeId)).size, 10)
  for (const [i, { game }] of recent.entries()) {
    assert.equal(game.seasonMec, 10)
    assert.equal(game.gameMode, 3)
    assert.equal(game.battleRank, 0)
    if (i) assert.ok(game.beginTs <= recent[i - 1]!.game.beginTs)
  }
})

test('event log separates scheduled rounds, realm choices and persistent snapshots', () => {
  const { rounds } = replays[0]!
  const events = rounds.map((view, i) => roundEvents(view, rounds[i - 1]))
  assert.deepEqual(
    events.flatMap((e) => e.visitors.map((v) => v.round)),
    [1, 6, 12],
  )
  assert.deepEqual(
    events[4]!.talents.map((t) => t.id),
    [2, 3],
  )
  assert.deepEqual(events[4]!.levels, [2, 3])
  assert.equal(events[5]!.slots, 8)
  assert.deepEqual(events[5]!.talents, [])
  assert.deepEqual(
    events[5]!.strategies.map((s) => s.id),
    [6],
  )
  assert.deepEqual(
    events[3]!.dao.map((d) => d.selected),
    [27],
  )
  assert.deepEqual(events[4]!.dao, [])
  for (const replay of replays) {
    const log = replay.rounds.map((view, i) => roundEvents(view, replay.rounds[i - 1]))
    const hand = replay.rounds.at(-1)!.self.privateData
    assert.deepEqual(
      log.flatMap((e) => e.strategies),
      hand.xianMoData.strategies,
    )
    assert.deepEqual(
      log.flatMap((e) => e.dao),
      hand.daoYunSelectionDatas,
    )
    assert.deepEqual(
      log.flatMap((e) => e.talents),
      hand.talentSelectionDatas,
    )
  }
})

test('snapshot contains ten distinct games from the current mechanism, newest first', () => {
  assert.deepEqual(
    replays.map(({ game }) => game.codeId),
    [35429975, 35429974, 35429973, 35429967, 35429950, 35429937, 35429912, 35429908, 35429905, 35429903],
  )
  assert.equal(dateTime(replays[0]!.game.beginTs), '2026-12-25 18:50:10')
  assert.equal(replays.flatMap((r) => r.rounds).length, 193)
  for (const { game, rounds } of replays) {
    assert.equal(game.seasonMec, 10)
    assert.equal(game.battleRank, 0)
    assert.equal(game.gameMode, 3)
    rounds.forEach(({ round, self, opponent, won }, index) => {
      assert.equal(round.round, index + 1)
      assert.equal(self.publicData.characterId, game.charId)
      assert.equal((won ? self : opponent).publicData.uid, round.winerId)
      assert.ok([self, opponent].some((p) => p.publicData.uid === round.firstPlayerId))
      for (const player of [self, opponent]) {
        assert.equal(slots(player.privateData).length, 8)
      }
    })
  }
})

test('p1 and p2 alternate, but the main perspective and outcomes stay consistent', () => {
  const { rounds, game } = replays[0]!
  assert.equal(rounds[0]!.round.p1, rounds[0]!.self)
  assert.equal(rounds.at(-1)!.round.p2, rounds.at(-1)!.self)
  assert.deepEqual(
    rounds.filter((r) => !r.won).map((r) => r.round.round),
    [12, 13, 14],
  )
  assert.equal(rounds.at(-1)!.self.publicData.life, 36)
  assert.equal(rounds.at(-1)!.opponent.publicData.life, -30)
  assert.deepEqual(score(game), { label: '道心', start: 4405, change: 84 })
  assert.equal(score(replays[1]!.game).change, 91)
  assert.throws(() => perspective(rounds[0]!.round, 'missing'))
})

test('unlocked zero, locked slot and card levels remain distinct', () => {
  const { rounds } = replays[0]!
  assert.deepEqual(slots(rounds[0]!.self.privateData), [
    4000013,
    4010023,
    4000061,
    null,
    null,
    null,
    null,
    null,
  ])
  assert.equal(slots(rounds.at(-1)!.self.privateData)[7], 0)
  assert.deepEqual(cardInfo(4020039), { base: 4000039, level: 3, realmId: undefined })
})

test('realm variants keep their configured level, including the ten-million ID range', () => {
  assert.deepEqual(cardInfo(19), { base: 19, level: 3, realmId: 1 })
  assert.deepEqual(cardInfo(4010086), { base: 4000086, level: 1, realmId: 2 })
  assert.deepEqual(cardInfo(10040078), { base: 10000078, level: 1, realmId: 5 })
  for (const { rounds } of replays) {
    for (const { self, opponent } of rounds) {
      for (const { privateData } of [self, opponent]) {
        for (const id of [...privateData.usedCards, ...privateData.handCards]) {
          const { level } = cardInfo(id)
          assert.ok(level >= 1 && level <= 3, `Invalid level for ${id}`)
        }
      }
    }
  }
})
