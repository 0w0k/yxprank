"""Refresh the public site from a single consistent dataset revision."""
import argparse
from concurrent.futures import ProcessPoolExecutor
import json
from pathlib import Path

import msgspec

from analysis import aggregate, regular_season
from download import CACHE, discover, download
from extract import extract, first_place, ranked_games, view_path, MIN_SCORE, OUTPUT, RANKED, SEASON
from timeline import build, pack_samples

BATCH = 16


def past_season(counts, boundary):
    # A full batch without regular games must contain preseason or reach an older season.
    if len(counts) < BATCH:
        return False
    last = {version for row in counts[-BATCH:] for version in row}
    if any(map(regular_season, last)):
        return False
    if not any(regular_season(version) for row in counts for version in row):
        return False
    return bool(last) or any(0 < season < SEASON for season in boundary)


def prior_seasons(entry):
    for info, _ in ranked_games(download(entry)):
        yield info.seasonMec


def collect(entries, workers, discard=False):
    counts = []
    with ProcessPoolExecutor(workers) as pool:
        for offset in range(0, len(entries), BATCH):
            batch = entries[offset:offset+BATCH]
            paths = [CACHE / Path(entry['path']).name for entry in batch]
            temporary = [path for path in paths if discard and not path.exists()]
            counts.extend(pool.map(extract, batch))
            print(f"{len(counts)} archives through {batch[-1]['bucket']}", flush=True)
            done = past_season(counts, prior_seasons(batch[-1]))
            for path in temporary:
                path.unlink(missing_ok=True)
            if done:
                break
    return list(reversed(entries[:len(counts)]))


def recent(entries):
    # The separate inspection sample keeps ranked winners without a score threshold.
    latest = {}
    for index, entry in enumerate(reversed(entries)):
        for info, raw in first_place(download(entry)):
            if not regular_season(info.version):
                continue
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


def refresh(revision, workers, discard=False):
    CACHE.mkdir(parents=True, exist_ok=True)
    OUTPUT.mkdir(parents=True, exist_ok=True)
    entries = collect(discover(revision), workers, discard)
    paths = [view_path(entry) for entry in entries]
    versions = aggregate(paths)
    for version, data in versions.items():
        if set(data['modes']) != {RANKED}:
            raise ValueError(f'Expected ranked games only in {version}')
        print(version, data['firstBucket'], data['lastBucket'], data['audit'], flush=True)
    report = dict(revision=entries[0]['revision'], seasonMec=SEASON, scope='season', threshold=MIN_SCORE,
                  battleRank=0, gameMode=RANKED, archives=len(entries), versions=versions)
    timeline, samples = build(report, paths)
    files = dict(analysis=report, timeline=timeline, recent=recent(entries))
    sample_dir = Path('data/samples')
    sample_dir.mkdir(exist_ok=True)
    for hero, rows in samples.items():
        temp = sample_dir / f'{hero}.part'
        temp.write_bytes(pack_samples(rows))
        temp.replace(temp.with_suffix('.bin'))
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
    parser.add_argument('--discard-archives', action='store_true',
                        help='Remove newly downloaded raw archives after reducing each batch')
    args = parser.parse_args()
    refresh(args.revision, args.workers, args.discard_archives)
