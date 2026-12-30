"""Aggregate one observation per verified (game code, main UID) and version."""
from collections import Counter, defaultdict
import json
from pathlib import Path

import msgspec
import zstandard

from download import CACHE, REVISION
from extract import OUTPUT, MIN_SCORE, SEASON


def item_counts():
    # Views ever, final views, present rounds, winning rounds, copies or new final talents.
    return [0] * 5


def group():
    return dict(samples=0, rounds=0, wins=0, placements=[0] * 8,
                talents=defaultdict(item_counts), cards=defaultdict(item_counts),
                strategies=defaultdict(lambda: [0, 0, 0]))


def card_family(card):
    return card - (card // 10000 % 100) * 10000


def add_view(stats, view):
    rounds = view['rounds']
    stats['samples'] += 1
    stats['placements'][view['placement']] += 1
    stats['rounds'] += len(rounds)
    seen = {'cards': set(), 'talents': set()}
    decisions = {}
    for index, (_, won, talents, board, choices) in enumerate(rounds):
        stats['wins'] += won
        cards = [card_family(n) for n in board]
        for category, ids in (('talents', talents), ('cards', cards)):
            table = stats[category]
            for key, copies in Counter(ids).items():
                row = table[key]
                row[0] += key not in seen[category]
                row[1] += index == len(rounds) - 1
                row[2] += 1
                row[3] += won
                if category == 'cards':
                    row[4] += copies
                seen[category].add(key)
        # Each selection persists in subsequent round snapshots. Use its last record.
        for choice in choices:
            decisions[choice['id']] = choice

    # For talents, use the last column for final holdings absent in the first round.
    for key in set(rounds[-1][2]) - set(rounds[0][2]):
        stats['talents'][key][4] += 1
    selected = set()
    for choice in decisions.values():
        offers = set(choice['pendings'])
        pick = choice['selected']
        for option in offers:
            stats['strategies'][option][0] += 1
        if pick in offers:
            row = stats['strategies'][pick]
            row[1] += 1
            row[2] += pick not in selected
            selected.add(pick)
        else:
            stats['outside'] = stats.get('outside', 0) + 1


def unique_views(views, audit):
    # Restrict placement before deduplication so another rank cannot replace a winner.
    groups = defaultdict(list)
    for item in views:
        if item['placement'] != 0:
            continue
        audit['passing'] += 1
        if item['error']:
            audit[item['error']] += 1
        else:
            groups[item['code'], item['uid']].append(item)
    for candidates in groups.values():
        first = candidates[0]
        if any(item['rounds'] != first['rounds'] or item['hero'] != first['hero']
               for item in candidates[1:]):
            audit['conflict'] += len(candidates)
            continue
        audit['duplicates'] += len(candidates) - 1
        yield first


def aggregate(files):
    decoder = zstandard.ZstdDecompressor()
    by_version = {}
    for path in files:
        data = msgspec.json.decode(decoder.decompress(path.read_bytes()))
        for version, count in data['counts'].items():
            record = by_version.setdefault(version, dict(
                audit=Counter(), modes=Counter(), heroes=defaultdict(group)))
            audit = record['audit']
            audit['records'] += count
            audit['missingScore'] += data['missing'].get(version, 0)
            if not record.get('firstBucket'):
                record['firstBucket'] = path.name.split('.')[0]
            record['lastBucket'] = path.name.split('.')[0]
            passing = (v for v in data['views'] if v['version'] == version)
            codes = set()
            for view in unique_views(passing, audit):
                stamp = view['start']
                record['start'] = min(stamp, record.get('start', stamp))
                record['end'] = max(stamp, record.get('end', stamp))
                codes.add(view['code'])
                record['modes'][view['mode']] += 1
                add_view(record['heroes'][view['hero']], view)
            audit['games'] += len(codes)
    versions = sorted(by_version, key=lambda key: tuple(map(int, key.split('.'))), reverse=True)
    if len(versions) < 4:
        raise ValueError('Need a preceding version to verify the lower boundary')
    return {key: by_version[key] for key in versions[:3]}


if __name__ == '__main__':
    manifest = json.loads((CACHE / 'manifest.json').read_text())
    paths = [OUTPUT / (Path(e['path']).name.split('.')[0] + '.json.zst') for e in manifest]
    versions = aggregate(paths)
    for key, record in versions.items():
        print(key, record['firstBucket'], record['lastBucket'], record['audit'], record['modes'])
        print('Ranks', list(map(sum, zip(*(g['placements'] for g in record['heroes'].values())))))
    report = dict(revision=REVISION, seasonMec=SEASON, threshold=MIN_SCORE, battleRank=0,
                  archives=len(paths), versions=versions)
    Path('data/analysis.json').write_text(json.dumps(report, sort_keys=True, separators=(',', ':')))
