"""Build per-round event counts from the same views as the character report."""
from bisect import bisect_right
from collections import Counter, defaultdict
import gzip

import msgspec
import zstandard

from analysis import card_family, strategy_choices, unique_views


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
                dao=Counter(), daoOffers=Counter(), cards=Counter(), hand=Counter(), handOnly=Counter(),
                nextEligible=Counter(), nextPlayed=Counter())


def add_hand(row, hand, board, following):
    if hand is None:
        return
    totals = row['totals']
    totals['handSamples'] += 1
    totals['handSize'] += len(hand)
    totals['emptyHands'] += not hand
    in_hand = {card_family(card) for card in hand}
    reserved = in_hand - board
    row['hand'].update(in_hand)
    row['handOnly'].update(reserved)
    if following is not None and reserved:
        row['nextEligible'].update(reserved)
        row['nextPlayed'].update(reserved.intersection(map(card_family, following)))


def add_timeline(timeline, view):
    rounds = []
    talent_choices = []
    previous = set()
    prior_state = {}
    level = 1
    seen_realms = set()
    dao = {}
    for index, (snapshot, state) in enumerate(zip(view['rounds'], view['progress'], strict=True), 1):
        number, won, talents, board, _ = snapshot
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
        picks = []
        for choice in state['talents']:
            if choice['id'] not in seen_realms:
                seen_realms.add(choice['id'])
                row['picks'][choice['selected']] += 1
                picks.append(choice['selected'])
                talent_choices.append([number, choice['id'], choice['selected'],
                                       sorted(set(choice.get('pendings') or []))])
        held = set(talents)
        row['held'].update(held)
        row['gained'].update(held - previous)
        previous = held
        played = {card_family(card) for card in board}
        row['cards'].update(played)
        following = view['rounds'][index][3] if index < len(view['rounds']) else None
        hand = state.get('hand')
        add_hand(row, hand, played, following)
        # Anonymous round tuple shared with src/analysis/samples.ts.
        rounds.append([int(won), state['exp'], state['life'], level, uses, talents, board, picks, hand])

        # These lists persist. The key is the event round, even if the record changes later.
        for choice in state['dao']:
            dao[choice['id']] = choice

    strategies = []
    strategy_rounds = set()
    for choice in strategy_choices(view):
        number = choice['id']
        if not 1 <= number <= len(view['rounds']):
            raise ValueError(f"Invalid strategy round in {view['code']}")
        row = timeline[number]
        if number not in strategy_rounds:
            row['totals']['strategies'] += 1
            strategy_rounds.add(number)
        offers = set(choice['pendings'])
        row['offers'].update(offers)
        strategies.append([number, choice['selected'], sorted(offers)])
        if choice['selected'] in offers:
            row['strategies'][choice['selected']] += 1
    dao_choices = []
    for number, choice in dao.items():
        if not 1 <= number <= len(view['rounds']):
            raise ValueError(f"Invalid Dao Yun round in {view['code']}")
        offers = sorted(set(choice.get('pendings') or []))
        selected = choice['selected']
        dao_choices.append([number, selected, offers])
        row = timeline[number]
        row['totals']['dao'] += 1
        row['daoOffers'].update(offers)
        if selected in offers:
            row['dao'][selected] += 1
    return dict(career=view.get('career', 0), strategies=strategies, dao=dao_choices,
                talentChoices=talent_choices, rounds=rounds)


def build(report, paths):
    if report.get('battleRank') != 0:
        raise ValueError('Expected a first-place report')
    result = {v: defaultdict(lambda: defaultdict(round_stats)) for v in report['versions']}
    samples = defaultdict(lambda: defaultdict(list))
    decoder = zstandard.ZstdDecompressor()
    for path in paths:
        data = msgspec.json.decode(decoder.decompress(path.read_bytes()))
        for version in result.keys() & data['counts'].keys():
            views = (v for v in data['views'] if v['version'] == version)
            for view in unique_views(views, Counter()):
                sample = add_timeline(result[version][view['hero']], view)
                samples[view['hero']][version].append(msgspec.Raw(msgspec.json.encode(sample)))

    for version, data in report['versions'].items():
        for hero, stats in data['heroes'].items():
            rows = result[version][int(hero)]
            if (rows[1]['totals']['views'] != stats['samples']
                    or sum(r['totals']['views'] for r in rows.values()) != stats['rounds']):
                raise ValueError(f'Inconsistent samples for {version} / {hero}')
    return dict(revision=report['revision'], battleRank=0, versions=result), samples


def pack_samples(versions):
    """Keep one compressed payload per hero without UID, game code or player names."""
    raw = msgspec.json.encode(versions)
    return gzip.compress(raw, compresslevel=4, mtime=0)
