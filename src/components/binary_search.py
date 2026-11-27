from collections.abc import Sequence
from dataclasses import dataclass


@dataclass(frozen=True)
class SearchStep:
    mid: int
    lo: int
    hi: int


@dataclass(frozen=True)
class SearchTrace:
    steps: tuple[SearchStep, ...]
    insertion_index: int
    found: bool


def trace_lower_bound(keys: Sequence[int], target: int) -> SearchTrace:
    """Return post-probe intervals and the first possible position in ascending keys."""
    lo, hi = 0, len(keys)
    steps = []
    while lo < hi:
        mid = (lo + hi) // 2
        if keys[mid] < target:
            lo = mid + 1
        else:
            hi = mid
        steps.append(SearchStep(mid, lo, hi))
    return SearchTrace(tuple(steps), lo, lo < len(keys) and keys[lo] == target)
