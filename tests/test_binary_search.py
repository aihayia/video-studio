from bisect import bisect_left
from itertools import combinations_with_replacement
import unittest

from src.components.binary_search import SearchStep, trace_lower_bound


class LowerBoundTests(unittest.TestCase):
    def test_duplicate_target_trace(self):
        result = trace_lower_bound((3, 8, 12, 19, 24, 42, 42, 58), 42)
        self.assertEqual(result.steps, (SearchStep(4, 5, 8), SearchStep(6, 5, 6), SearchStep(5, 5, 5)))
        self.assertEqual(result.insertion_index, 5)
        self.assertTrue(result.found)

    def test_matches_standard_library_with_empty_absent_and_duplicate_values(self):
        for length in range(6):
            for keys in combinations_with_replacement(range(-2, 3), length):
                for target in range(-3, 4):
                    with self.subTest(keys=keys, target=target):
                        result = trace_lower_bound(keys, target)
                        self.assertEqual(result.insertion_index, bisect_left(keys, target))
                        self.assertEqual(result.found, target in keys)
                        lo, hi = 0, len(keys)
                        for step in result.steps:
                            self.assertEqual(step.mid, (lo + hi) // 2)
                            self.assertLess(step.hi - step.lo, hi - lo)
                            lo, hi = step.lo, step.hi
                        self.assertEqual((lo, hi), (result.insertion_index, result.insertion_index))
