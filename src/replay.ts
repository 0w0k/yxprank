import names from '../data/names.json' with { type: 'json' }

// Only type the fields used by the UI. Keep the original payload intact for inspection and export.
export interface Choice {
  id: number
  pendings: number[]
  selected: number
}

export interface Player {
  publicData: {
    uid: string
    username: string
    characterId: number
    sect: number
    career: number
    level: number
    life: number
    exp: number
    extraMaxHp: number
    talents: number[]
    winRoundCount: number
    loseRoundCount: number
    lastRoundData: { life: number }
  }
  privateData: {
    handCards: number[]
    usedCards: number[]
    unlockGrids: number
    deckCardCount: Record<number, number>
    replaceCardChance: number
    replaceCardChanceLimit: number
    qiYun: number
    talentSelectionDatas: Choice[]
    daoYunSelectionDatas: Choice[]
    cardSelectionData?: { group: { cardIds: number[] }; selected: number }
    xianMoData: {
      strategies: Choice[]
      suanNiSelectionData?: Choice
      npcDisplayDatas: { id: number; round: number }[]
    }
  }
}

export interface Round {
  round: number
  p1: Player
  p2: Player
  winerId: string // Spelling in the archive.
  firstPlayerId: string
  battleTime: number
  huiHeCount: number
  lifeDamage: number
  hpDelta: number
}

export interface Game {
  codeId: number
  beginTs: number
  endTs: number
  seasonMec: number
  gameMode: number
  version: string
  uid: string
  charId: number
  career: number
  battleRank: number
  beginRankScore: number
  diffRankScore: number
  isDaoXinRank: boolean
  beginDaoXinRankScore: number
  diffDaoXinRankScore: number
  round: number
  roundStats: Round[]
}

export function perspective(round: Round, uid: string) {
  const { p1, p2 } = round
  const [self, opponent] = p1.publicData.uid === uid ? [p1, p2] : [p2, p1]
  if (self.publicData.uid !== uid || opponent.publicData.uid === uid) {
    throw new Error(`第 ${round.round} 轮无法唯一识别主视角 ${uid}`)
  }
  return { round, self, opponent, won: round.winerId === uid }
}

export function parseReplay(raw: string) {
  const payload: { code: number; data: Game } = JSON.parse(raw)
  const game = payload.data
  const rounds = game.roundStats.map((round) => perspective(round, game.uid))
  if (!rounds.length || rounds.length !== game.round) throw new Error(`对局 ${game.codeId} 轮次不完整`)
  return { raw, payload, game, rounds }
}

export type Replay = ReturnType<typeof parseReplay>
export type View = ReturnType<typeof perspective>

export function roundEvents({ self, round }: View, previous?: View) {
  const { publicData: current, privateData: hand } = self
  const before = previous?.self
  const { strategies, npcDisplayDatas, suanNiSelectionData } = hand.xianMoData
  const onRound = ({ id }: Choice) => id === round.round
  const card = hand.cardSelectionData
  const lastCard = before?.privateData.cardSelectionData
  const previousLevel = before?.publicData.level ?? 0
  const changed =
    card &&
    (card.selected !== lastCard?.selected || JSON.stringify(card.group) !== JSON.stringify(lastCard?.group))

  return {
    levels: Array.from({ length: current.level - previousLevel }, (_, i) => previousLevel + i + 1),
    slots: before && hand.unlockGrids > before.privateData.unlockGrids ? hand.unlockGrids : undefined,
    gained: current.talents.filter((id) => !before?.publicData.talents.includes(id)),
    lost: before?.publicData.talents.filter((id) => !current.talents.includes(id)) ?? [],
    talents: hand.talentSelectionDatas.filter(
      (choice) => !before?.privateData.talentSelectionDatas.some(({ id }) => id === choice.id),
    ),
    visitors: npcDisplayDatas.filter((npc) => npc.round === round.round),
    strategies: strategies.filter(onRound),
    dao: hand.daoYunSelectionDatas.filter(onRound),
    suanNi: suanNiSelectionData && onRound(suanNiSelectionData) ? suanNiSelectionData : undefined,
    card: changed ? card : undefined,
  }
}

export type RoundEvents = ReturnType<typeof roundEvents>

const fixedLevels: Record<number, number> = names.fixedLevels

export function cardInfo(id: number) {
  const variant = id < 0 ? 0 : Math.floor(id / 10000) % 100
  const base = id - variant * 10000
  // Dream cards and 澄心剑胚 use the variant for realm instead of card level.
  const fixed = fixedLevels[base]
  return { base, level: fixed ?? variant + 1, realmId: fixed ? variant + 1 : undefined }
}

export function slots({ usedCards, unlockGrids }: Player['privateData']) {
  // ID 0 is an ordinary attack in an unlocked slot, and padding otherwise.
  return usedCards.map((id, index) => (index < unlockGrids ? id : null))
}

const beijing = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Shanghai',
  dateStyle: 'short',
  timeStyle: 'medium',
})

export function dateTime(timestamp: number) {
  return beijing.format(timestamp)
}

export function duration(game: Game) {
  const seconds = Math.floor((game.endTs - game.beginTs) / 1000)
  return `${Math.floor(seconds / 60)}分${seconds % 60}秒`
}

export function score(game: Game) {
  return game.isDaoXinRank
    ? { label: '道心', start: game.beginDaoXinRankScore, change: game.diffDaoXinRankScore }
    : { label: '天梯', start: game.beginRankScore, change: game.diffRankScore }
}
