"""Site data for the Claims settlement and Registered insurers tabs.

    site/data/claims.json    the published claims movement per quarter, for the market and each stream
    site/data/registry.json  the published registered insurers by year, and IRA's printed counts

Both read only what claims.py and registry.py wrote, so they follow config/scope.csv.
"""
import json
import os
import sys

import pandas as pd

from .common import PROCESSED, REF, SITE, read_csv

CODES = {"opening": "o", "intimated": "i", "revived": "rv", "paid": "p", "declined": "d", "closed": "c",
         "declined_closed": "dc", "closing": "cl", "actionable": "a"}


def names():
    out = {}
    for c in read_csv(os.path.join(REF, "life_companies.csv")):
        if c["company_id"] == c["stream_id"] or c["stream_id"] not in out:
            out[c["stream_id"]] = c["display_name"]
    for c in read_csv(os.path.join(REF, "general_companies.csv")):   # general insurers carry the prefix nl_ on the site
        if c["company_id"] == c["stream_id"]:
            out["nl_" + c["stream_id"]] = c["display_name"]
    return out


def claims():
    p = os.path.join(PROCESSED, "claims_settlement.csv")
    if not os.path.exists(p):
        return None
    df = pd.read_csv(p)
    if df.empty:
        return None
    if "suspect" in df:
        df = df[df.suspect.fillna("") == ""]   # flagged spikes stay in the CSV, not on the site
    gen = df.business != "long_term"
    df.loc[gen, "stream_id"] = "nl_" + df.stream_id[gen].fillna("")
    have = sorted(df.period.unique(), key=lambda s: (int(s[:4]), int(s[5])))
    # every quarter from the first to the last, so the quarters IRA did not publish show as gaps
    y0, q0, y1, q1 = int(have[0][:4]), int(have[0][5]), int(have[-1][:4]), int(have[-1][5])
    periods = [f"{y}Q{q}" for y in range(y0, y1 + 1) for q in range(1, 5) if (y, q) >= (y0, q0) and (y, q) <= (y1, q1)]
    pidx = {p: i for i, p in enumerate(periods)}
    n = len(periods)
    out = {"periods": periods, "published": have, "businesses": sorted(df.business.unique()), "market": {}, "streams": {}, "names": names()}
    for (b, u), g in df.groupby(["business", "unit"]):
        m = g.groupby("period")[list(CODES)].sum(min_count=1)
        out["market"].setdefault(b, {})[u] = {CODES[f]: [None if pd.isna(m[f].get(p)) else round(float(m[f].get(p)))
                                                          for p in periods] for f in CODES}
        for sid, h in g[g.stream_id.notna() & (g.stream_id != "")].groupby("stream_id"):
            h = h.groupby("period")[list(CODES)].sum(min_count=1)
            arr = {}
            for f in CODES:
                a = [None] * n
                for per, v in h[f].items():
                    if not pd.isna(v):
                        a[pidx[per]] = round(float(v))
                if any(x is not None for x in a):
                    arr[CODES[f]] = a
            out["streams"].setdefault(sid, {}).setdefault(b, {})[u] = arr
    rp = os.path.join(PROCESSED, "claims_declined_reasons.csv")
    if os.path.exists(rp):
        r = pd.read_csv(rp)
        keys = ["not_covered", "lapsed", "unpaid_premium", "non_disclosure", "time_barred", "documents", "other", "total"]
        allr = r
        for name, biz, pre in (("reasons", "long_term", ""), ("reasons_general", "general", "nl_")):
          r = allr[allr.business == biz]
          rs = {"periods": sorted(r.period.unique()), "keys": keys, "market": {}, "streams": {}}
          for per, g in r.groupby("period"):
              rs["market"][per] = {k: [int(g[f"{k}_n"].fillna(0).sum()), round(float(g[f"{k}_a"].fillna(0).sum()))] for k in keys}
              for sid, h in g[g.stream_id.notna()].groupby("stream_id"):
                  v = {k: [int(h[f"{k}_n"].fillna(0).sum()), round(float(h[f"{k}_a"].fillna(0).sum()))] for k in keys}
                  if v["total"][0] or any(x[0] for x in v.values()):
                      rs["streams"].setdefault(pre + sid, {})[per] = v
          out[name] = rs
    return out


def registry():
    p = os.path.join(PROCESSED, "registered_insurers.csv")
    if not os.path.exists(p):
        return None
    df = pd.read_csv(p, dtype=str).fillna("")
    pc = os.path.join(PROCESSED, "registered_counts_printed.csv")
    printed = {}
    if os.path.exists(pc):
        for r in read_csv(pc):
            printed.setdefault(r["year"], {})[r["type"]] = int(r["companies"])
    return {"years": sorted({int(y) for y in df.year}), "names": names(), "printed": printed,
            "rows": [dict(y=int(r.year), n=r.name, t=r.type, s=r.segment, c=r.classes, id=r.stream_id or r.company_id, src=r.source)
                     for r in df.itertuples()]}


def main():
    os.makedirs(os.path.join(SITE, "data"), exist_ok=True)
    for name, fn in (("claims", claims), ("registry", registry)):
        d = fn()
        if d is None:
            print(f"sitedata: no {name} data yet")
            continue
        with open(os.path.join(SITE, "data", f"{name}.json"), "w") as f:
            json.dump(d, f, separators=(",", ":"))
        print(f"sitedata: wrote {name}.json")
    return 0


if __name__ == "__main__":
    sys.exit(main())
