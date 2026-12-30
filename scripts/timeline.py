"""Build per-round event counts from the same views as the character report."""
from collections import Counter, defaultdict
from base64 import b64encode
import gzip
import json
from pathlib import Path

import msgspec
import zstandard

from analysis import card_family, unique_views
from download import CACHE, REVISION
from extract import OUTPUT, MIN_SCORE, SEASON


def round_stats():
    return dict(totals=Counter(), realms=Counter(), breakthroughs=Counter(), picks=Counter(),
                held=Counter(), gained=Counter(), strategies=Counter(), offers=Counter(),
                dao=Counter(), cards=Counter())


def add_timeline(timeline, view):
    previous = set()
    level = 1
    seen_realms = set()
    decisions = {}
    dao = {}
    for index, (snapshot, state) in enumerate(zip(view['rounds'], view['progress'], strict=True), 1):
        number, won, talents, board, choices = snapshot
        if number != index:
            raise ValueError(f"Missing round in {view['code']}")
        row = timeline[number]
        totals = row['totals']
        totals['views'] += 1
        totals['wins'] += won
        totals['exp'] += state['exp']
        totals['life'] += state['life']
        row['realms'][state['level']] += 1
        if state['level'] > level:
            totals['advanced'] += 1
            row['breakthroughs'].update(range(level + 1, state['level'] + 1))
        level = state['level']

        # Talent choice IDs denote realms. A player may make several choices in one round.
        for choice in state['talents']:
            if choice['id'] not in seen_realms:
                seen_realms.add(choice['id'])
                row['picks'][choice['selected']] += 1
        held = set(talents)
        row['held'].update(held)
        row['gained'].update(held - previous)
        previous = held
        row['cards'].update({card_family(card) for card in board})

        # These lists persist. The key is the event round, even if the record changes later.
        for choice in choices:
            decisions[choice['id']] = choice
        for choice in state['dao']:
            dao[choice['id']] = choice['selected']

    for number, choice in decisions.items():
        if not 1 <= number <= len(view['rounds']):
            raise ValueError(f"Invalid strategy round in {view['code']}")
        row = timeline[number]
        row['totals']['strategies'] += 1
        offers = set(choice['pendings'])
        row['offers'].update(offers)
        if choice['selected'] in offers:
            row['strategies'][choice['selected']] += 1
    for number, selected in dao.items():
        if not 1 <= number <= len(view['rounds']):
            raise ValueError(f"Invalid Dao Yun round in {view['code']}")
        timeline[number]['totals']['dao'] += 1
        timeline[number]['dao'][selected] += 1


def build(report):
    if report.get('battleRank') != 0:
        raise ValueError('Expected a first-place report')
    if (report['revision'], report['seasonMec'], report['threshold']) != (REVISION, SEASON, MIN_SCORE):
        raise ValueError('Rebuild the character report first')
    result = {v: defaultdict(lambda: defaultdict(round_stats)) for v in report['versions']}
    boards = defaultdict(lambda: defaultdict(lambda: defaultdict(list)))
    decoder = zstandard.ZstdDecompressor()
    for entry in json.loads((CACHE / 'manifest.json').read_text()):
        path = OUTPUT / (Path(entry['path']).name.split('.')[0] + '.json.zst')
        data = msgspec.json.decode(decoder.decompress(path.read_bytes()))
        for version in result.keys() & data['counts'].keys():
            views = (v for v in data['views'] if v['version'] == version)
            for view in unique_views(views, Counter()):
                add_timeline(result[version][view['hero']], view)
                rounds = boards[view['hero']][version]
                for number, won, _, cards, _ in view['rounds']:
                    rounds[number].append([int(won), *cards])

    for version, data in report['versions'].items():
        for hero, stats in data['heroes'].items():
            rows = result[version][int(hero)]
            if (rows[1]['totals']['views'] != stats['samples']
                    or sum(r['totals']['views'] for r in rows.values()) != stats['rounds']):
                raise ValueError(f'Inconsistent samples for {version} / {hero}')
    return dict(revision=REVISION, battleRank=0, versions=result), boards


def pack_boards(versions):
    """Keep exact card order, levels, empty attacks and outcome. Inflate only the selected hero."""
    for rounds in versions.values():
        for records in rounds.values():
            records.sort()
    raw = json.dumps(versions, separators=(',', ':'), sort_keys=True).encode()
    return b64encode(gzip.compress(raw, compresslevel=4, mtime=0)).decode('ascii')


if __name__ == '__main__':
    report = json.loads(Path('data/analysis.json').read_text())
    timeline, boards = build(report)
    Path('data/timeline.json').write_text(json.dumps(timeline, sort_keys=True, separators=(',', ':')))
    packed = {hero: pack_boards(by_version) for hero, by_version in boards.items()}
    Path('data/boards.json').write_text(json.dumps(packed, sort_keys=True, separators=(',', ':')))
