import unittest

from collections import Counter, defaultdict
from analysis import add_view, group, unique_views, regular_season, version_key
from extract import Header, qualifies, reduce_view
from timeline import add_hand, add_timeline, estimate_exchanges, round_stats
from refresh import past_season, BATCH


class AnalysisTest(unittest.TestCase):
    def test_hand_size_counts_copies_but_next_board_counts_families_once(self):
        row = round_stats()
        add_hand(row, None, set(), [])
        add_hand(row, [], set(), [])
        add_hand(row, [1000001, 1010001, 2, -1], {2}, [1020001, 1020001, 2])
        add_hand(row, [1000001], set(), None)
        self.assertEqual(row['totals'], dict(handSize=5, handSamples=3, emptyHands=1))
        self.assertEqual(row['hand'], {1000001: 2, 2: 1, -1: 1})
        self.assertEqual(row['handOnly'], {1000001: 2, -1: 1})
        self.assertEqual(row['nextEligible'], {1000001: 1, -1: 1})
        self.assertEqual(row['nextPlayed'], {1000001: 1})

    def test_exchange_refills_cap_and_missing_data(self):
        self.assertEqual(estimate_exchanges(1, {}, 1), 2)
        state = dict(exchanges=27, exchangeLimit=25)
        for number, refill in [(9, 3), (10, 4), (14, 4), (15, 5), (19, 5), (20, 6), (25, 6)]:
            self.assertEqual(estimate_exchanges(number, state, 25), refill)
        self.assertEqual(estimate_exchanges(14, state, 29), 0)
        self.assertEqual(estimate_exchanges(14, state, 32), 0)
        self.assertEqual(estimate_exchanges(8, dict(exchanges=21, exchangeLimit=25), 11), 13)
        self.assertIsNone(estimate_exchanges(2, {}, 0))
        self.assertIsNone(estimate_exchanges(2, state, None))

    def test_average_includes_zero_and_omits_missing(self):
        rows = defaultdict(round_stats)
        for remaining in (0, 3, None, 8):
            state = dict(level=1, exp=0, life=100, talents=[], dao=[], exchanges=remaining)
            add_timeline(rows, dict(rounds=[[1, False, [], [], []]], progress=[state]))
        self.assertEqual(rows[1]['totals']['views'], 4)
        self.assertEqual(rows[1]['totals']['estimatedExchanges'], 3)
        self.assertEqual(rows[1]['totals']['exchangeSamples'], 3)

    def test_regular_season_excludes_preseason_even_in_mixed_archives(self):
        self.assertFalse(regular_season('001.0008.0000'))
        self.assertFalse(regular_season('001.0008.0001'))
        self.assertTrue(regular_season('001.0008.0002'))
        self.assertTrue(regular_season('1.8.10'))
        mixed = {'1.8.1': 4, '1.8.2': 5}
        preseason = [{'1.8.1': 4}] * BATCH
        self.assertFalse(past_season(preseason, [10]))
        self.assertFalse(past_season([mixed] + preseason[1:], [10]))
        self.assertTrue(past_season([mixed] + preseason, [10]))

    def test_season_boundary_needs_a_full_gap_and_an_earlier_ranked_season(self):
        rows = [{f'1.8.{i}': 4} for i in range(26, 1, -1)]
        self.assertGreater(version_key('1.8.10'), version_key('1.8.9'))
        empty = [{}] * BATCH
        self.assertFalse(past_season(rows, [9]))
        self.assertFalse(past_season(empty, [9]))
        self.assertFalse(past_season(rows + empty[1:], [9]))
        self.assertFalse(past_season(rows + empty, [0, 10]))
        self.assertTrue(past_season(rows + empty, [0, 9]))

    def test_only_ranked_games(self):
        for mode in (None, 0, 1, 2, 4):
            self.assertFalse(qualifies(Header(1, battleRank=0, gameMode=mode, seasonMec=10, beginRankScore=5200)))

    def test_strict_threshold_and_season(self):
        for score in (None, 0, 4500):
            self.assertFalse(qualifies(Header(1, battleRank=0, gameMode=3, seasonMec=10, beginRankScore=score)))
        self.assertFalse(qualifies(Header(1, battleRank=0, gameMode=3, seasonMec=9, beginRankScore=5200)))
        for rank in (None, 1, 7):
            self.assertFalse(qualifies(Header(1, battleRank=rank, gameMode=3, seasonMec=10, beginRankScore=5200)))
        self.assertTrue(qualifies(Header(1, battleRank=0, gameMode=3, seasonMec=10, beginRankScore=4501)))

    def test_presence_and_copy_counts(self):
        stats = group()
        pick = {'id': 1, 'pendings': [1001, 1002, 1002], 'selected': 1002}
        add_view(stats, dict(placement=0, rounds=[
            [1, False, [1, 3], [1000001, 1010001, 0], [pick]],
            [2, True, [1, 5], [1020001], [pick]],
        ]))
        self.assertEqual(stats['cards'][1000001], [1, 1, 2, 1, 3])
        self.assertEqual(stats['cards'][0], [1, 0, 1, 0, 1])
        self.assertEqual(stats['talents'][1], [1, 1, 2, 1, 0])
        self.assertEqual(stats['talents'][5], [1, 1, 1, 1, 1])
        self.assertEqual(stats['strategies'][1001], [1, 0, 0])
        self.assertEqual(stats['strategies'][1002], [1, 1, 1])

    def test_null_choice_data_keeps_board_and_skips_unrecorded_events(self):
        main = dict(publicData=dict(uid='A', characterId=1, talents=[], level=1, exp=1, life=100),
                    privateData=dict(usedCards=[7], unlockGrids=1, xianMoData=None,
                                     talentSelectionDatas=None, daoYunSelectionDatas=None))
        game = dict(uid='A', charId=1, version='1', codeId=1, beginRankScore=4501,
                    gameMode=3, beginTs=0, roundStats=[dict(round=1, p1=main, p2=dict(publicData=dict(uid='B')))])
        view = reduce_view(game, 0)
        self.assertEqual(view['rounds'], [[1, False, [], [7], []]])
        sample = add_timeline(defaultdict(round_stats), view)
        for key in ('strategies', 'talentChoices', 'dao'):
            self.assertEqual(sample[key], [])

    def test_identity_and_locks(self):
        main = dict(publicData=dict(uid='A', characterId=1, talents=[10], level=1, exp=1, life=100),
                    privateData=dict(usedCards=[7, 0, 0], handCards=[9, 9], unlockGrids=2,
                                     replaceCardChance=1, replaceCardChanceLimit=25))
        other = dict(publicData=dict(uid='B', characterId=2))
        game = dict(uid='A', charId=1, career=6, version='1', codeId=1, beginRankScore=4501,
                    gameMode=2, beginTs=0, roundStats=[dict(round=1, p1=other, p2=main, winerId='A')])
        view = reduce_view(game, 0)
        self.assertEqual(view['career'], 6)
        self.assertEqual(view['progress'][0]['hand'], [9, 9])
        self.assertEqual(view['rounds'][0], [1, True, [10], [7, 0], []])
        self.assertEqual(view['progress'][0]['exchanges'], 1)
        self.assertEqual(view['progress'][0]['exchangeLimit'], 25)
        self.assertEqual(reduce_view(dict(game, uid='C'), 1)['error'], 'identity')
        self.assertEqual(reduce_view(dict(game, roundStats=[]), 1)['error'], 'empty')

    def test_first_place_only_before_deduplication(self):
        audit = Counter()
        a = dict(code=1, uid='A', placement=1, hero=1000002, rounds=[[1]], error=None)
        b = dict(a, uid='B', placement=0)
        views = list(unique_views([a, b, b, dict(b, placement=3, rounds=[[2]])], audit))
        self.assertEqual(views, [b])
        self.assertEqual(audit['duplicates'], 1)

    def test_suan_ni_skip_and_replacement_are_distinct_offers_in_one_round(self):
        skipped = dict(id=1, pendings=[31001, 31002, 25], selected=25)
        replacement = dict(id=1, pendings=[25001, 25003, 25004], selected=25003)
        hand = dict(usedCards=[0], unlockGrids=1, xianMoData=dict(
            strategies=[replacement], suanNiSelectionData=skipped))
        player = dict(publicData=dict(uid='A', characterId=1, talents=[], level=1, exp=0, life=100),
                      privateData=hand)
        rounds = [dict(round=n, p1=player, p2=dict(publicData=dict(uid='B'))) for n in (1, 2)]
        view = reduce_view(dict(uid='A', charId=1, version='1', codeId=1, beginRankScore=5000,
                                gameMode=3, beginTs=0, roundStats=rounds), 0)
        stats = group()
        add_view(stats, view)
        self.assertEqual(stats['strategies'][25], [1, 1, 1])
        self.assertEqual(stats['strategies'][31001], [1, 0, 0])
        self.assertEqual(stats['strategies'][25003], [1, 1, 1])
        rows = defaultdict(round_stats)
        sample = add_timeline(rows, view)
        self.assertEqual(len(sample['strategies']), 2)
        self.assertEqual(rows[1]['totals']['strategies'], 1)
        self.assertEqual(rows[1]['strategies'], {25: 1, 25003: 1})
        self.assertEqual(rows[2]['strategies'], {})

    def test_round_positions_and_persistent_decisions(self):
        rows = defaultdict(round_stats)
        pick = dict(id=1, pendings=[20, 21], selected=20)
        opening = dict(level=1, exp=1, life=100, talents=[], dao=[])
        advanced = dict(opening, level=3, talents=[dict(id=2, selected=41, pendings=[41, 43]), dict(id=3, selected=42)],
                        dao=[dict(id=2, selected=27, pendings=[27, 27, 12])])
        sample = add_timeline(rows, dict(career=1, code=123, uid='A', rounds=[
            [1, True, [40], [0], [pick]],
            [2, False, [40, 41, 42], [1000001, 1010001], [pick]],
            [3, True, [40, 41, 42], [0], [pick]],
        ], progress=[opening, advanced, advanced]))
        self.assertEqual(sample['talentChoices'], [[2, 2, 41, [41, 43]], [2, 3, 42, []]])
        self.assertEqual(sample['dao'], [[2, 27, [12, 27]]])
        self.assertEqual(rows[2]['daoOffers'], {12: 1, 27: 1})
        self.assertEqual(sample['career'], 1)
        self.assertEqual(sample['strategies'], [[1, 20, [20, 21]]])
        self.assertEqual(sample['rounds'][1][7], [41, 42])
        self.assertEqual(rows[1]['strategies'], {20: 1})
        self.assertEqual(rows[2]['strategies'], {})
        self.assertEqual(rows[2]['totals']['advanced'], 1)
        self.assertEqual(rows[2]['breakthroughs'], {2: 1, 3: 1})
        self.assertEqual(rows[2]['picks'], {41: 1, 42: 1})
        self.assertEqual(rows[2]['cards'], {1000001: 1})
        self.assertEqual(rows[2]['dao'], {27: 1})
        self.assertFalse(rows[3]['picks'] or rows[3]['gained'] or rows[3]['dao'])


if __name__ == '__main__':
    unittest.main()
