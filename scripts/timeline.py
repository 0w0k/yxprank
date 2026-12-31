"""Build per-round event counts from the same views as the character report."""
from base64 import b64encode
from bisect import bisect_right
from collections import Counter, defaultdict
import gzip
import json

import msgspec
import zstandard

from analysis import card_family, unique_views


def estimate_exchanges(number, previous, remaining):
    """Infer uses from the previous capped balance and natural refill, before any bonuses."""
    if remaining is None:
        return None
    carry = 0
    if number > 1:
        balance = previous.get('exchanges')
        limit = previous.get('exchangeLimit')
        if balance is None or limit is None:
            return None
        carry = min(balance, limit)
    # Natural refill starts at 3 and increases by 1 on rounds 10, 15 and 20.
    refill = 3 + bisect_right((10, 15, 20), number)
    return max(0, carry + refill - remaining)


def round_stats():
    return dict(totals=Counter(), realms=Counter(), breakthroughs=Counter(), picks=Counter(),
                held=Counter(), gained=Counter(), strategies=Counter(), offers=Counter(),
                dao=Counter(), cards=Counter())


def add_timeline(timeline, view):
    previous = set()
    prior_state = {}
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
        uses = estimate_exchanges(number, prior_state, state.get('exchanges'))
        prior_state = state
        if uses is not None:
            totals['estimatedExchanges'] += uses
            totals['exchangeSamples'] += 1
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


def build(report, paths):
    if report.get('battleRank') != 0:
        raise ValueError('Expected a first-place report')
    result = {v: defaultdict(lambda: defaultdict(round_stats)) for v in report['versions']}
    boards = defaultdict(lambda: defaultdict(lambda: defaultdict(list)))
    decoder = zstandard.ZstdDecompressor()
    for path in paths:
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
    return dict(revision=report['revision'], battleRank=0, versions=result), boards


def pack_boards(versions):
    """Keep exact card order, levels, empty attacks and outcome. Inflate only the selected hero."""
    for rounds in versions.values():
        for records in rounds.values():
            records.sort()
    raw = json.dumps(versions, separators=(',', ':'), sort_keys=True).encode()
    return b64encode(gzip.compress(raw, compresslevel=4, mtime=0)).decode('ascii')
