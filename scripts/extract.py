"""Reduce each archive to main-view fields. Never extract archive paths to disk."""
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import hashlib
import json
import tarfile

import msgspec
import zstandard

from download import CACHE, REVISION

SEASON = 10
MIN_SCORE = 4500
OUTPUT = Path('.cache/views') / f'{REVISION[:12]}-{SEASON}-{MIN_SCORE}-p0'


class Header(msgspec.Struct):
    codeId: int
    battleRank: int | None = None
    version: str = ''
    seasonMec: int = 0
    beginRankScore: int | None = None


class Envelope(msgspec.Struct):
    data: Header


header = msgspec.json.Decoder(Envelope)


def qualifies(info):
    return (info.seasonMec == SEASON and info.battleRank == 0
            and info.beginRankScore is not None and info.beginRankScore > MIN_SCORE)


def reduce_view(game, placement):
    """Require the same main UID and character on every recorded board."""
    uid = game['uid']
    hero = game['charId']
    rounds = []
    progress = []
    error = None
    for r in game['roundStats']:
        players = [r[key] for key in ('p1', 'p2') if r[key]['publicData']['uid'] == uid]
        if len(players) != 1 or players[0]['publicData']['characterId'] != hero:
            error = 'identity'
            break
        player = players[0]
        hand = player['privateData']
        board = hand['usedCards'][:hand['unlockGrids']]
        strategies = hand.get('xianMoData', {}).get('strategies', [])
        rounds.append([r['round'], r.get('winerId') == uid, player['publicData']['talents'],
                       board, strategies])
        public = player['publicData']
        progress.append(dict(level=public['level'], exp=public['exp'], life=public['life'],
                             talents=hand.get('talentSelectionDatas', []),
                             dao=hand.get('daoYunSelectionDatas', [])))
    if not game['roundStats']:
        error = 'empty'
    return dict(code=game['codeId'], placement=placement, uid=uid, hero=hero,
                version=game['version'], score=game['beginRankScore'], mode=game['gameMode'],
                start=game['beginTs'], error=error, rounds=[] if error else rounds,
                progress=[] if error else progress)


def extract(entry):
    path = CACHE / Path(entry['path']).name
    target = OUTPUT / (path.name.split('.')[0] + '.json.zst')
    if target.exists():
        return
    if hashlib.sha256(path.read_bytes()).hexdigest() != entry['lfs']['oid']:
        raise ValueError(f'Checksum mismatch: {path}')
    views = []
    counts = Counter()
    missing = Counter()
    with path.open('rb') as f, zstandard.ZstdDecompressor().stream_reader(f) as stream:
        with tarfile.open(fileobj=stream, mode='r|', bufsize=262144) as archive:
            for entry in archive:
                if not entry.name.endswith('_p0.json'):
                    continue
                raw = archive.extractfile(entry).read()
                info = header.decode(raw).data
                if info.seasonMec != SEASON or info.battleRank != 0:
                    continue
                counts[info.version] += 1
                if info.beginRankScore is None:
                    missing[info.version] += 1
                if not qualifies(info):
                    continue
                code, rank = Path(entry.name).stem.split('_p')
                if int(code) != info.codeId:
                    raise ValueError(entry.name)
                views.append(reduce_view(msgspec.json.decode(raw)['data'], int(rank)))
    result = msgspec.json.encode(dict(counts=dict(counts), missing=dict(missing), views=views))
    tmp = target.with_suffix('.part')
    tmp.write_bytes(zstandard.ZstdCompressor(level=2).compress(result))
    tmp.replace(target)


if __name__ == '__main__':
    OUTPUT.mkdir(exist_ok=True, parents=True)
    entries = json.loads((CACHE / 'manifest.json').read_text())
    with ProcessPoolExecutor(5) as pool:
        for i, _ in enumerate(pool.map(extract, entries), 1):
            if i % 10 == 0 or i == len(entries):
                print(i, '/', len(entries), flush=True)
