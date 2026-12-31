"""Reduce each archive to main-view fields. Never extract archive paths to disk."""
from collections import Counter
from pathlib import Path
import tarfile

import msgspec
import zstandard

from download import download

SEASON = 10
MIN_SCORE = 4500
RANKED = 3
OUTPUT = Path('.cache/reduced') / f'v6-{SEASON}-{MIN_SCORE}-p0-mode{RANKED}'


def view_path(entry):
    return OUTPUT / f"{entry['bucket']}.{entry['sha256']}.json.zst"


class Header(msgspec.Struct):
    codeId: int
    battleRank: int | None = None
    version: str = ''
    seasonMec: int = 0
    gameMode: int | None = None
    beginRankScore: int | None = None


class Envelope(msgspec.Struct):
    data: Header


header = msgspec.json.Decoder(Envelope)


def ranked_winner(info):
    return info.seasonMec == SEASON and info.battleRank == 0 and info.gameMode == RANKED


def qualifies(info):
    return ranked_winner(info) and info.beginRankScore is not None and info.beginRankScore > MIN_SCORE


def reduce_view(game, placement):
    """Require the same main UID and character on every recorded board."""
    uid = game['uid']
    hero = game['charId']
    rounds = []
    progress = []
    suan_ni = None
    error = None
    for r in game['roundStats']:
        players = [r[key] for key in ('p1', 'p2') if r[key]['publicData']['uid'] == uid]
        if len(players) != 1 or players[0]['publicData']['characterId'] != hero:
            error = 'identity'
            break
        player = players[0]
        hand = player['privateData']
        board = hand['usedCards'][:hand['unlockGrids']]
        season = hand.get('xianMoData') or {}
        strategies = season.get('strategies') or []
        # Skipping into Suan Ni replaces this round's regular offer in strategies.
        suan_ni = season.get('suanNiSelectionData') or suan_ni
        rounds.append([r['round'], r.get('winerId') == uid, player['publicData']['talents'],
                       board, strategies])
        public = player['publicData']
        progress.append(dict(level=public['level'], exp=public['exp'], life=public['life'],
                             hand=hand.get('handCards'),
                             exchanges=hand.get('replaceCardChance'),
                             exchangeLimit=hand.get('replaceCardChanceLimit'),
                             talents=hand.get('talentSelectionDatas') or [],
                             dao=hand.get('daoYunSelectionDatas') or []))
    if not game['roundStats']:
        error = 'empty'
    return dict(code=game['codeId'], placement=placement, uid=uid, hero=hero, career=game.get('career', 0),
                version=game['version'], score=game['beginRankScore'], mode=game['gameMode'],
                start=game['beginTs'], error=error, rounds=[] if error else rounds,
                progress=[] if error else progress, suanNi=None if error else suan_ni)


def ranked_games(path):
    with path.open('rb') as f, zstandard.ZstdDecompressor().stream_reader(f) as stream:
        with tarfile.open(fileobj=stream, mode='r|', bufsize=262144) as archive:
            for entry in archive:
                if not entry.name.endswith('_p0.json'):
                    continue
                raw = archive.extractfile(entry).read()
                info = header.decode(raw).data
                if info.battleRank != 0 or info.gameMode != RANKED:
                    continue
                code, _ = Path(entry.name).stem.split('_p')
                if int(code) != info.codeId:
                    raise ValueError(entry.name)
                yield info, raw


def first_place(path):
    for info, raw in ranked_games(path):
        if info.seasonMec == SEASON:
            yield info, raw


def extract(entry):
    target = view_path(entry)
    if target.exists():
        raw = zstandard.ZstdDecompressor().decompress(target.read_bytes())
        return msgspec.json.decode(raw)['counts']
    views = []
    counts = Counter()
    missing = Counter()
    for info, raw in first_place(download(entry)):
        counts[info.version] += 1
        if info.beginRankScore is None:
            missing[info.version] += 1
        if qualifies(info):
            views.append(reduce_view(msgspec.json.decode(raw)['data'], 0))
    result = msgspec.json.encode(dict(counts=dict(counts), missing=dict(missing), views=views))
    tmp = target.with_suffix('.part')
    tmp.write_bytes(zstandard.ZstdCompressor(level=2).compress(result))
    tmp.replace(target)
    return dict(counts)
