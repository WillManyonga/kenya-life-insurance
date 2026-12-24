"""The country profile agrees with the accounts it is built from."""
import json, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = json.load(open(os.path.join(ROOT, "site", "data", "profile.json"), encoding="utf-8"))["years"]


def test_classes_and_insurers_add_to_the_market():
    assert set(P) == {str(y) for y in range(2016, 2016 + len(P))}
    for y, g in P.items():
        assert {s["key"] for s in g["segments"]} == {"life", "non_life"}
        for s in g["segments"]:
            t = s["total"][0]
            assert abs(sum(r[1] or 0 for r in s["lines"]) - t) < .001 * t, (y, s["key"], "classes")
            assert abs(sum(r[1] or 0 for r in s["insurers"]) - t) < .001 * t, (y, s["key"], "insurers")


def test_growth_is_flagged_across_a_missing_return():
    r = next(r for s in P["2025"]["segments"] for r in s["insurers"] if r[0] == "SanlamAllianz General")
    assert r[7] == 1
