"""Aggregate one observation per verified (game code, main UID) and version."""
from collections import Counter, defaultdict

import msgspec
import zstandard


def version_key(version):
    return tuple(map(int, version.split('.')))


# Season 10 also tags preseason replays as seasonMec=10. The first regular patch
# shares archive buckets with 1.8.1, so filter individual versions, never whole files.
def regular_season(version):
    return version_key(version) >= (1, 8, 2)


def item_counts():
    # Views ever, final views, present rounds, winning rounds, copies or new final talents.
    return [0] * 5


def group():
    return dict(samples=0, rounds=0, wins=0, placements=[0] * 8,
                talents=defaultdict(item_counts), cards=defaultdict(item_counts),
                strategies=defaultdict(lambda: [0, 0, 0]))


def card_family(card):
    if card < 0:  # -1 is 走火入魔.
        return card
    return card - (card // 10000 % 100) * 10000


def strategy_choices(view):
    # Snapshots repeat earlier rounds. A Suan Ni skip and its replacement are two
    # different offers in the same round, each with its own selected option.
    final = {choice['id']: choice for row in view['rounds'] for choice in row[4]}
    skipped = view.get('suanNi')
    if (skipped and skipped.get('selected') in (skipped.get('pendings') or [])
            and skipped != final.get(skipped['id'])):
        yield skipped
    yield from final.values()


def add_view(stats, view):
    rounds = view['rounds']
    stats['samples'] += 1
    stats['placements'][view['placement']] += 1
    stats['rounds'] += len(rounds)
    seen = {'cards': set(), 'talents': set()}
    for index, (_, won, talents, board, _) in enumerate(rounds):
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

    # For talents, use the last column for final holdings absent in the first round.
    for key in set(rounds[-1][2]) - set(rounds[0][2]):
        stats['talents'][key][4] += 1
    selected = set()
    for choice in strategy_choices(view):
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
               or item.get('suanNi') != first.get('suanNi')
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
            if not regular_season(version):
                continue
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
    versions = sorted(by_version, key=version_key, reverse=True)
    if not versions:
        raise ValueError('No ranked games for the selected season')
    return {key: by_version[key] for key in versions}
