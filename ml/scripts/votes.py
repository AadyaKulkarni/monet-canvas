"""Count blind-test votes.

    python scripts/votes.py path/to/folder/with/votes-files
"""
import json
import sys
from math import comb
from pathlib import Path

PAIRS = [("both", "brushwork"), ("both", "model"), ("brushwork", "model")]


def two_sided(k, n):
    """Chance of a split at least this uneven if people were just guessing."""
    if n == 0:
        return 1.0
    return min(1.0, 2 * sum(comb(n, i) for i in range(max(k, n - k), n + 1)) / 2**n)


def main():
    files = sorted(Path(sys.argv[1]).glob("votes-*.json"))
    votes = [v for f in files for v in json.loads(f.read_text(encoding="utf-8"))]
    print("%d people, %d votes\n" % (len(files), len(votes)))
    print("| Pair | First wins | Second wins | Can't tell | Chance if guessing |")
    print("| --- | --- | --- | --- | --- |")
    for a, b in PAIRS:
        mine = [v["choice"] for v in votes if {v["left"], v["right"]} == {a, b}]
        x, y = mine.count(a), mine.count(b)
        print("| %s vs %s | %d | %d | %d | %.3f |" % (a, b, x, y, mine.count("same"), two_sided(x, x + y)))


if __name__ == "__main__":
    main()
