"""Refresh the public site from a single consistent dataset revision."""
import argparse
from concurrent.futures import ProcessPoolExecutor
import json
from pathlib import Path

import msgspec

from analysis import aggregate, version_key, PATCH_COUNT
from download import CACHE, discover, download
from extract import extract, first_place, view_path, MIN_SCORE, OUTPUT, RANKED, SEASON
from timeline import build, pack_samples

BATCH = 16


def past_window(counts):
    # Adjacent releases can overlap in an archive. Continue through a full older batch.
    versions = sorted({v for row in counts for v in row}, key=version_key, reverse=True)
    if len(versions) <= PATCH_COUNT or len(counts) < BATCH:
        return False
    newest = set(versions[:PATCH_COUNT])
    return all(row and newest.isdisjoint(row) for row in counts[-BATCH:])


def collect(entries, workers):
    counts = []
    with ProcessPoolExecutor(workers) as pool:
        for offset in range(0, len(entries), BATCH):
            batch = entries[offset:offset+BATCH]
            counts.extend(pool.map(extract, batch))
            print(f"{len(counts)} archives through {batch[-1]['bucket']}", flush=True)
            if past_window(counts):
                break
    return list(reversed(entries[:len(counts)]))


def recent(entries):
    # The separate inspection sample keeps ranked winners without a score threshold.
    latest = {}
    for index, entry in enumerate(reversed(entries)):
        for info, raw in first_place(download(entry)):
            game = msgspec.json.decode(raw)['data']
            rounds = game['roundStats']
            if not rounds or game['round'] != len(rounds):
                continue
            if all(sum(r[side]['publicData']['uid'] == game['uid'] for side in ('p1', 'p2')) == 1
                   for r in rounds):
                latest[info.codeId] = (game['beginTs'], raw)
        if index >= 1 and len(latest) >= 10:
            break
    if len(latest) < 10:
        raise ValueError('Incomplete single-game sample')
    ids = sorted(latest, key=lambda key: (latest[key][0], key), reverse=True)[:10]
    return [latest[code][1].decode('utf8') for code in ids]


def refresh(revision, workers):
    CACHE.mkdir(parents=True, exist_ok=True)
    OUTPUT.mkdir(parents=True, exist_ok=True)
    entries = collect(discover(revision), workers)
    paths = [view_path(entry) for entry in entries]
    versions = aggregate(paths)
    for version, data in versions.items():
        if set(data['modes']) != {RANKED}:
            raise ValueError(f'Expected ranked games only in {version}')
        print(version, data['firstBucket'], data['lastBucket'], data['audit'], flush=True)
    report = dict(revision=entries[0]['revision'], seasonMec=SEASON, threshold=MIN_SCORE,
                  battleRank=0, gameMode=RANKED, archives=len(entries), versions=versions)
    timeline, samples = build(report, paths)
    packed = {hero: pack_samples(rows) for hero, rows in samples.items()}
    files = dict(analysis=report, timeline=timeline, samples=packed, recent=recent(entries))
    for name, payload in files.items():
        path = Path('data') / f'{name}.json'
        temp = path.with_suffix('.part')
        temp.write_text(json.dumps(payload, sort_keys=True, separators=(',', ':')), encoding='utf8')
        temp.replace(path)
    print('Snapshot', report['revision'], flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--revision', default='main')
    parser.add_argument('--workers', type=int, default=5)
    args = parser.parse_args()
    refresh(args.revision, args.workers)
