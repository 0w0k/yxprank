import unittest

from collections import Counter
from analysis import add_view, group, unique_views
from extract import Header, qualifies, reduce_view


class AnalysisTest(unittest.TestCase):
    def test_strict_threshold_and_season(self):
        for score in (None, 0, 4500):
            self.assertFalse(qualifies(Header(1, seasonMec=10, beginRankScore=score)))
        self.assertFalse(qualifies(Header(1, seasonMec=9, beginRankScore=5200)))
        self.assertTrue(qualifies(Header(1, seasonMec=10, beginRankScore=4501)))

    def test_presence_and_copy_counts(self):
        stats = group()
        pick = {'id': 1, 'pendings': [1001, 1002, 1002], 'selected': 1002}
        add_view(stats, dict(placement=2, rounds=[
            [1, False, [1, 3], [1000001, 1010001, 0], [pick]],
            [2, True, [1, 5], [1020001], [pick]],
        ]))
        self.assertEqual(stats['cards'][1000001], [1, 1, 2, 1, 3])
        self.assertEqual(stats['cards'][0], [1, 0, 1, 0, 1])
        self.assertEqual(stats['talents'][1], [1, 1, 2, 1, 0])
        self.assertEqual(stats['talents'][5], [1, 1, 1, 1, 1])
        self.assertEqual(stats['strategies'][1001], [1, 0, 0])
        self.assertEqual(stats['strategies'][1002], [1, 1, 1])

    def test_identity_and_locks(self):
        main = dict(publicData=dict(uid='A', characterId=1, talents=[10]),
                    privateData=dict(usedCards=[7, 0, 0], unlockGrids=2))
        other = dict(publicData=dict(uid='B', characterId=2))
        game = dict(uid='A', charId=1, version='1', codeId=1, beginRankScore=4501,
                    gameMode=2, beginTs=0, roundStats=[dict(round=1, p1=other, p2=main, winerId='A')])
        view = reduce_view(game, 0)
        self.assertEqual(view['rounds'][0], [1, True, [10], [7, 0], []])
        self.assertEqual(reduce_view(dict(game, uid='C'), 1)['error'], 'identity')
        self.assertEqual(reduce_view(dict(game, roundStats=[]), 1)['error'], 'empty')

    def test_multiple_views_per_game_and_duplicate_files(self):
        audit = Counter()
        a = dict(code=1, uid='A', placement=1, hero=1000002, rounds=[[1]], error=None)
        b = dict(a, uid='B', placement=0)
        views = list(unique_views([a, b, dict(a, placement=3)], audit))
        self.assertEqual(views, [a, b])
        self.assertEqual(audit['duplicates'], 1)


if __name__ == '__main__':
    unittest.main()
