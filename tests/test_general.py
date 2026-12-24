"""The non-life tables add up, every printed name is mapped, and mergers point the right way."""
import csv, gzip, json, os

from kli.general import Names, classify

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
rd = lambda *p: list(csv.DictReader(open(os.path.join(ROOT, *p), encoding="utf-8")))


def test_names_follow_the_period():
    n = Names()
    assert n("JUBILEE INSURANCE COMPANY LIMITED", "2019Q4") == "jubilee_composite"
    assert n("JUBILEE GENERAL INSURANCE LIMITED", "2020Q1") == "jubilee_general"
    assert n("JUBILEE HEALTH INSURANCE LTD", "2022Q1") == "jubilee_health"
    assert n("UAP INSURANCE COMPANY LIMITED", "2018Q1") == n("OLD MUTUAL GENERAL INSURANCE KENYA LIMITED", "2024Q1") == "old_mutual"
    assert n("AIG INSURANCE COMPANY LIMITED", "2020Q1") == n("NCBA INSURANCE COMPANY LIMITED", "2025Q1")
    for old in ("sanlam", "jubilee_general", "allianz_kenya"):
        assert n.companies[old]["stream_id"] == "sanlam_allianz"


def test_sheet_name_beats_a_repeated_title():
    t = "APPENDIX 18: SUMMARY OF NET PREMIUM INCOME UNDER GENERAL INSURANCE BUSINESS"
    assert classify("INWARD", t) == "inward" and classify("NPI", t) == "net"


def test_no_unmapped_general_names():
    assert not rd("validation", "general_unmapped_names.csv")


def test_checks_stay_clean():
    c = [r for r in rd("validation", "general_checks.csv") if r["check"] != "tables_found"]
    assert len(c) > 50000 and sum(r["result"] != "pass" for r in c) / len(c) < .005
    assert all(r["result"] == "pass" for r in c if r["check"].startswith("uw ="))


def test_site_totals_match_the_accounts():
    d = json.load(open(os.path.join(ROOT, "site", "data", "general.json")))
    k = d["periods"].index("2025Q4")
    site = sum((e["l"]["total"]["dp"][k] or 0) + ((e["l"]["total"].get("iw") or [0] * 99)[k] or 0) for e in d["entities"].values() if e["g"] == "insurer" and e["l"]["total"].get("dp"))
    acc = sum(float(r["value"]) for r in csv.DictReader(gzip.open(os.path.join(ROOT, "data", "processed", "general_accounts.csv.gz"), "rt"))
              if r["period"] == "2025Q4" and r["segment"] == "insurer" and r["account"] == "revenue" and r["line"] in ("direct", "inward"))
    assert abs(site - acc) < 100
