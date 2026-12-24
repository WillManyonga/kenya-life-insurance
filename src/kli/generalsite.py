"""Site data for the non-life pages, from what kli.general wrote.

  site/data/general.json                         every insurer and reinsurer by class, period and measure (KSh thousands, year to date)
  data/processed/general_annual_by_company.csv   the same totals for full years, with ratios
  validation/general_return_flags.csv            returns that look stale, nil or out of line, kept in the data and listed here

Two adjustments are made here, never in the extracted files:
  * gross premium by class is taken as direct + inward where IRA's gross table disagrees with both (Geminia, Kenya Orient and Monarch, Q2 2024: the gross table
    is out of date while the direct premium table and the revenue account were updated);
  * company totals come from the revenue account, which always adds up; the class tables fill in only where there is no account figure.
"""
import collections
import json
import os
import sys

import pandas as pd

from .common import CONFIG, PROCESSED, REF, SITE, VALIDATION, read_csv, write_csv
from .general import CLASSES

SHORT = {"gross": "gp", "direct": "dp", "inward": "iw", "net": "np", "earned": "ne", "incurred": "ci", "paid": "cp", "commission": "co", "expenses": "me", "uw": "uw"}
LABELS = {"aviation": "Aviation", "engineering": "Engineering", "fire_domestic": "Fire domestic", "fire_industrial": "Fire industrial", "liability": "Liability",
          "marine": "Marine", "motor_private": "Motor private", "motor_commercial": "Motor commercial", "motor_psv": "Motor commercial PSV",
          "personal_accident": "Personal accident", "theft": "Theft", "workmens_compensation": "Workmen's compensation", "medical": "Medical",
          "miscellaneous": "Miscellaneous", "total": "All non-life"}
PLK = {"profit_before_tax": "pbt", "profit_after_tax": "pat", "insurance_revenue": "ir", "service_expense": "ise", "net_reinsurance": "nre", "service_result": "isr",
       "net_investment": "nii", "investment_income": "pii"}


def main():
    b = pd.read_csv(os.path.join(PROCESSED, "general_by_class.csv.gz"))
    a = pd.read_csv(os.path.join(PROCESSED, "general_accounts.csv.gz"))
    comp = {r["company_id"]: r for r in read_csv(os.path.join(REF, "general_companies.csv"))}
    periods = sorted(a.period.unique())
    ix = {p: i for i, p in enumerate(periods)}
    V = collections.defaultdict(dict)   # (company, class, measure) -> {period: value}
    for r in b.itertuples():
        if r.measure in SHORT:
            V[(r.company_id, r.business_class, SHORT[r.measure])][r.period] = r.value
    for r in a[a.account == "revenue"].itertuples():
        k = {**SHORT, "outward": "ow", "investment": "ii", "operating": "op"}.get(r.line)
        if k and r.value:
            V[(r.company_id, "total", k)][r.period] = r.value
    have = {SHORT[m]: set(g.period) for m, g in b.groupby("measure") if m in SHORT}
    cos = sorted({k[0] for k in V})
    flags = []
    for c in cos:
        for p in periods:
            g = lambda cl, m: V[(c, cl, m)].get(p, 0) if (c, cl, m) in V else 0
            for cl in CLASSES:
                if p in have["dp"] and p in have["iw"] and abs(g(cl, "dp") + g(cl, "iw") - g(cl, "gp")) > max(5, .002 * abs(g(cl, "gp"))):
                    V[(c, cl, "gp")][p] = g(cl, "dp") + g(cl, "iw")
                    if cl == "total":
                        flags.append(dict(period=p, company_id=c, flag="gross table not updated", detail="gross premium by class taken as direct + inward"))
                if cl != "total" and p not in have["uw"] and all(p in have[m] for m in ("ne", "ci", "co", "me")):
                    uw = g(cl, "ne") - g(cl, "ci") - g(cl, "co") - g(cl, "me")
                    if uw:
                        V[(c, cl, "uw")][p] = uw
    for c in cos:   # returns that look wrong: nil, unchanged since the quarter before, or falling within a year
        gp = V.get((c, "total", "gp"), {})
        act = [p for p in periods if gp.get(p)]
        for p, q in zip(periods, periods[1:]):
            x, y = gp.get(p), gp.get(q)
            if not y and act and act[0] < q < act[-1]:
                flags.append(dict(period=q, company_id=c, flag="no figures", detail="no premium printed; the company reports before and after"))
            elif x and y and p[:4] == q[:4] and abs(x - y) < 1:
                flags.append(dict(period=q, company_id=c, flag="unchanged", detail="same year-to-date premium as the quarter before"))
            elif x and y and p[:4] == q[:4] and y < .98 * x:
                flags.append(dict(period=p, company_id=c, flag="higher than next quarter", detail=f"year-to-date premium KSh {x/1e6:.2f}bn, then KSh {y/1e6:.2f}bn"))
    ents = {}
    for (c, cl, m), v in V.items():
        arr = [None] * len(periods)
        for p, x in v.items():
            arr[ix[p]] = round(x)
        if any(arr):
            ents.setdefault(c, dict(n=comp[c]["display_name"], g=comp[c]["segment"], s=comp[c]["stream_id"], t=comp[c]["notes"], l={}, p={}))["l"].setdefault(cl, {})[m] = arr
    for (c, k), g in a[a.account == "pl"].groupby(["company_id", "line"]):
        if k in PLK and c in ents:
            arr = [None] * len(periods)
            for r in g.itertuples():
                arr[ix[r.period]] = round(r.value)
            if any(arr):
                ents[c]["p"][PLK[k]] = arr
    fx = {r["year"]: float(r["kes_per_usd"]) for r in read_csv(os.path.join(CONFIG, "fx_kes_usd.csv")) if r["kes_per_usd"]}
    ev = [[r["effective_date"], r["event_type"], r["from_company_id"], r["to_company_id"], r["description"], r["source_url"]] for r in read_csv(os.path.join(REF, "general_events.csv"))]
    names = {c["company_id"]: c["display_name"] for c in comp.values()}
    out = dict(periods=periods, classes=[[c, LABELS[c]] for c in CLASSES], entities=ents, streams={s: names[s] for s in sorted({comp[c]["stream_id"] for c in ents})},
               fx=fx, events=ev, flags=[[f["period"], f["company_id"], f["flag"], f["detail"]] for f in flags], byclass={m: [int(p in have[m]) for p in periods] for m in have})
    json.dump(out, open(os.path.join(SITE, "data", "general.json"), "w"), separators=(",", ":"))
    write_csv(os.path.join(VALIDATION, "general_return_flags.csv"), flags, ["period", "company_id", "flag", "detail"])
    rows = []
    for c in ents:
        for p in periods:
            if not p.endswith("Q4"):
                continue
            g = {m: (V.get((c, "total", m)) or {}).get(p) for m in ("gp", "np", "ne", "ci", "co", "me", "uw", "ii")}
            if not g["gp"]:
                continue
            pbt = (ents[c]["p"].get("pbt") or [None] * len(periods))[ix[p]]
            ne = g["ne"]
            rt = lambda *ks: round(sum(g[k] or 0 for k in ks) / ne, 4) if ne and ne > 0 else ""
            rows.append(dict(year=int(p[:4]), company_id=c, company=ents[c]["n"], segment=ents[c]["g"], stream_id=ents[c]["s"], gross_premium=g["gp"], net_premium=g["np"], earned_premium=ne,
                             claims_incurred=g["ci"], net_commission=g["co"], management_expenses=g["me"], underwriting_result=g["uw"], investment_income=g["ii"], profit_before_tax=pbt,
                             claims_ratio=rt("ci"), commission_ratio=rt("co"), expense_ratio=rt("me"), combined_ratio=rt("ci", "co", "me")))
    write_csv(os.path.join(PROCESSED, "general_annual_by_company.csv"), sorted(rows, key=lambda r: (r["year"], r["segment"], -r["gross_premium"])))
    print(f"generalsite: {len(ents)} companies, {len(periods)} periods, {len(flags)} returns flagged; general.json {os.path.getsize(os.path.join(SITE,'data','general.json'))//1024} KB")
    return 0


if __name__ == "__main__":
    sys.exit(main())
