"""Extract the general (non-life) insurance tables from IRA's quarterly statistics workbooks.

Reads the same workbooks as the life pipeline (data/raw/quarterly, with the 2017 annual statistics
workbook standing in for the Q4 2017 workbook IRA never published) and writes:

  data/processed/general_by_class.csv.gz       period, insurer, class of business, measure, value
  data/processed/general_accounts.csv.gz       period, insurer, revenue account and profit and loss lines
  data/processed/general_annual_by_company.csv full-year premium, claims, expense and underwriting figures per insurer
  data/processed/general_printed_totals.csv    IRA's own total rows, kept for the checks
  validation/general_checks.csv                every check, with its result
  validation/general_unmapped_names.csv        names no pattern in reference/general_names.csv matched (should be empty)

Figures are kept as IRA prints them: KSh thousands, year to date, unaudited. Measures by class:
  gross     gross premium income (direct plus inward reinsurance)      earned    net earned premium
  direct    gross direct premium                                      paid      net claims paid
  inward    inward reinsurance premium                                incurred  net claims incurred
  net       net premium written                                       commission  net commission
  uw        underwriting profit or loss                               expenses  management expenses
"""
import collections
import glob
import os
import re
import sys
import warnings

import openpyxl

from .common import PROCESSED, RAW, REF, ROOT, VALIDATION, norm, norm_name, num, read_csv, write_csv

warnings.filterwarnings("ignore")
CLASSES = ["aviation", "engineering", "fire_domestic", "fire_industrial", "liability", "marine", "motor_private", "motor_commercial",
           "motor_psv", "personal_accident", "theft", "workmens_compensation", "medical", "miscellaneous", "total"]
CLASS_RX = [(r"aviation", "aviation"), (r"engineering", "engineering"), (r"fire domestic", "fire_domestic"), (r"fire indust", "fire_industrial"),
            (r"liability", "liability"), (r"marine", "marine"), (r"motor private", "motor_private"), (r"psv", "motor_psv"), (r"motor commercial", "motor_commercial"),
            (r"personal accident", "personal_accident"), (r"theft", "theft"), (r"workmen", "workmens_compensation"), (r"medical", "medical"),
            (r"miscell", "miscellaneous"), (r"^total", "total")]
MEASURE = [  # sheet name first (IRA sometimes repeats a neighbour's title), then the title
    ("sheet", r"^inward$", "inward"), ("sheet", r"^gdp$", "direct"), ("sheet", r"^npi$", "net"), ("sheet", r"^nepi$", "earned"),
    ("sheet", r"^com$", "commission"), ("sheet", r"^mgt$", "expenses"),
    ("title", r"market share|balance sheet|template", None), ("title", r"claims? ratio", "ratio"),
    ("title", r"gross premium income", "gross"), ("title", r"gross direct", "direct"), ("title", r"outward", "outward"), ("title", r"inward", "inward"),
    ("title", r"net earned premium", "earned"), ("title", r"net premium income", "net"),
    ("title", r"(claims paid|paid claims)", "paid"), ("title", r"(claims incurred|incurred claims)", "incurred"),
    ("title", r"commissions? under", "commission"), ("title", r"management expenses under", "expenses"),
    ("title", r"underwriting profit", "uw"), ("title", r"revenue accounts", "revenue"), ("title", r"profit & loss|profit and loss", "pl")]
REVENUE = [(r"gross direct", "direct"), (r"inward", "inward"), (r"outward", "outward"), (r"net premium written", "net"), (r"upr b/?f", "upr_bf"),
           (r"unexpired", "urr"), (r"upr c/?f", "upr_cf"), (r"net earned", "earned"), (r"incurred claims", "incurred"), (r"commis", "commission"),
           (r"expense", "expenses"), (r"underwriting", "uw"), (r"investment", "investment"), (r"operating", "operating")]
PL = [(r"^insurance revenue", "insurance_revenue"), (r"^insurance service expense", "service_expense"), (r"^net expenses from reins", "net_reinsurance"),
      (r"^insurance service result", "service_result"), (r"^net investment income", "net_investment"), (r"^net financial", "net_financial"),
      (r"^investment income", "investment_income"), (r"^profit before|before taxation", "profit_before_tax"), (r"^income tax|provision for tax", "tax"),
      (r"^profit for the|after taxation", "profit_after_tax"), (r"^profit transferred", "from_revenue_profit"), (r"^loss transferred", "from_revenue_loss"),
      (r"^management expenses", "pl_expenses"), (r"^other income", "other_income")]


def classify(sheet, title):
    for where, rx, key in MEASURE:
        if re.search(rx, sheet.strip() if where == "sheet" else title, re.I):
            return key
    return None


def pick(rules, label):
    return next((k for rx, k in rules if re.search(rx, label, re.I)), None)


def workbooks():
    out = []
    for f in sorted(glob.glob(os.path.join(RAW, "quarterly", "*", "IRA_*_Q*_Industry_Statistics.xls*"))):
        y, q = map(int, re.search(r"IRA_(\d{4})_Q(\d)_", f).groups())
        out.append((y, q, f))
    have = {y for y, q, _ in out if q == 4}
    for f in sorted(glob.glob(os.path.join(RAW, "annual", "IRA_Annual_Statistics_*.xls*"))):
        y = int(re.search(r"_(\d{4})\.", f).group(1))
        if y not in have and y >= 2015:
            out.append((y, 4, f))
    return sorted(out)


def read_workbook(y, q, path):
    """{(measure, segment, raw name): {column: value}} and the printed totals, one table per measure."""
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    data, totals, sheets = {}, {}, {}
    annual = "Annual" in os.path.basename(path)
    for ws in wb.worksheets:
        if re.match(r"\s*templ|table of|t\d+$", ws.title, re.I):
            continue
        rows = [tuple(r) for r in ws.iter_rows(values_only=True)]
        title = next((norm(c) for r in rows[:8] for c in r[:12] if isinstance(c, str) and len(norm(c)) > 25), "")
        if not re.search(r"GENERAL (INSURANCE )?BUSINESS", title, re.I) or re.search(r"MICRO", title + ws.title, re.I):
            continue
        key = classify(ws.title, title)
        if not key or key in sheets:
            continue
        d = re.search(r"(\d\d)\.(\d\d)\.(\d{4})", title)
        if annual and d and int(d.group(3)) != y:
            continue
        h = next(((i, j) for i, r in enumerate(rows[:20]) for j, c in enumerate(r[:5]) if isinstance(c, str) and re.match(r"company$", norm(c), re.I)), None)
        if not h:
            continue
        hi, hj = h
        cols, seen = {}, set()
        rules = {"revenue": REVENUE, "pl": PL}.get(key, CLASS_RX)
        for j in range(hj + 1, len(rows[hi])):
            lab = norm(rows[hi][j]) if rows[hi][j] is not None else ""
            if re.match(r"company$", lab, re.I):   # a second copy of the table to the right
                break
            k = pick(rules, lab) if lab else None
            if k == "urr":
                k = "urr_bf" if "urr_bf" not in seen else "urr_cf"
            if k and k not in seen:
                seen.add(k)
                cols[j] = k
        sheets[key] = (ws.title.strip(), title)
        seg = "insurer"
        for r in rows[hi + 1:]:
            nm = r[hj] if hj < len(r) else None
            if not isinstance(nm, str) or not nm.strip():
                continue
            u = norm_name(nm)
            if re.match(r"RE-?INSURE", u) and not re.search(r"COMPANY|CORPORATION", u):
                seg = "reinsurer"
            vals = {k: num(r[j]) if j < len(r) else None for j, k in cols.items()}
            if not any(v is not None for v in vals.values()):
                continue
            m = re.match(r"(GRAND )?TOTAL", u)
            if m:
                totals.setdefault((key, "grand" if m.group(1) else seg), vals)
            elif not re.match(r"AMOUNT|SOURCE|NOTE", u):
                data[(key, seg, norm(nm))] = vals
    wb.close()
    return data, totals, sheets


class Names:
    """reference/general_names.csv: first pattern that matches in its period wins; reference/general_companies.csv: ids, names, streams."""

    def __init__(self):
        self.rules = [(re.compile(r["pattern"]), r["valid_from"] or "0000Q0", r["valid_to"] or "9999Q9", r["company_id"]) for r in read_csv(os.path.join(REF, "general_names.csv"))]
        self.companies = {r["company_id"]: r for r in read_csv(os.path.join(REF, "general_companies.csv"))}

    def __call__(self, raw, period):
        u = norm_name(raw)
        return next((c for rx, lo, hi, c in self.rules if lo <= period <= hi and rx.search(u)), "")


def main():
    names = Names()
    books = workbooks()
    byclass, accounts, printed, checks, unmapped = [], [], [], [], set()

    def check(period, name, ok, detail):
        checks.append(dict(period=period, check=name, result="pass" if ok else "differs", detail=detail))

    for y, q, path in books:
        p = f"{y}Q{q}"
        data, totals, sheets = read_workbook(y, q, path)
        src = os.path.relpath(path, ROOT).replace(os.sep, "/")
        T = collections.defaultdict(dict)   # measure -> company -> column -> value
        for (m, seg, raw), vals in data.items():
            cid = names(raw, p)
            if not cid:
                unmapped.add((raw, p, m))
                continue
            segment = names.companies[cid]["segment"]
            if cid in T[m]:   # IRA prints the same company under two spellings: keep the row with figures
                a, b = T[m][cid], vals
                if any(v for v in b.values()) and any(v for v in a.values()) and any(abs((a.get(k) or 0) - (b.get(k) or 0)) > 1 for k in b):
                    check(p, "one_row_per_company", False, f"{m}: {raw} printed twice with different figures; added together")
                    vals = {k: (a.get(k) or 0) + (b.get(k) or 0) for k in b}
                elif any(v for v in a.values()):
                    continue
            T[m][cid] = vals
        # the total row of an insurer table that carries no total: the sum of its classes
        for m, cos in T.items():
            sh = sheets[m]
            if m == "ratio":
                continue
            if m in ("revenue", "pl"):
                for cid, v in cos.items():
                    for k, x in v.items():
                        if x is not None:
                            accounts.append(dict(period=p, year=y, quarter=q, account=m, company_id=cid, segment=names.companies[cid]["segment"], line=k, value=round(x, 3), source_file=src, source_sheet=sh[0]))
            else:
                for cid, v in cos.items():
                    s = sum(v.get(c) or 0 for c in CLASSES[:-1])
                    if v.get("total") is None:
                        v["total"] = s
                    elif abs(s - v["total"]) > max(5, .001 * abs(v["total"])):
                        check(p, "classes_add_to_total", False, f"{m}: {cid} classes {s:.0f} against total {v['total']:.0f}")
                    for c in CLASSES:
                        if v.get(c):
                            byclass.append(dict(period=p, year=y, quarter=q, company_id=cid, segment=names.companies[cid]["segment"], business_class=c, measure=m, value=round(v[c], 3), source_file=src, source_sheet=sh[0]))
        for (m, seg), v in totals.items():
            for k, x in v.items():
                if x is not None:
                    printed.append(dict(period=p, table=m, segment=seg, column=k, value=round(x, 3)))
        # against IRA's printed totals
        for m in T:
            if m == "ratio":
                continue
            if m == "pl":
                cols = ["insurance_revenue", "service_result", "profit_before_tax", "profit_after_tax"]
            elif m == "revenue":
                cols = ["direct", "outward", "net", "earned", "incurred", "commission", "expenses", "uw"]
            else:
                cols = CLASSES
            for seg in ("insurer", "reinsurer"):
                tv = totals.get((m, seg))
                if not tv:
                    continue
                for k in cols:
                    if tv.get(k) is None:
                        continue
                    s = sum((v.get(k) or 0) for cid, v in T[m].items() if names.companies[cid]["segment"] == seg)
                    check(p, f"printed_total:{m}", abs(s - tv[k]) <= max(10, .0005 * abs(tv[k])), f"{seg} {k}: companies {s:.0f}, printed {tv[k]:.0f}")
        # IRA's printed claims ratios against claims incurred / earned premium
        for cid, v in T.pop("ratio", {}).items():
            for c in CLASSES:
                e, i = T.get("earned", {}).get(cid, {}).get(c), T.get("incurred", {}).get(cid, {}).get(c)
                if v.get(c) is None or not e or not i or abs(e) < 1000:
                    continue
                r = 100 * i / e
                pr = v[c] * (100 if abs(v[c] - r / 100) < abs(v[c] - r) else 1)
                check(p, "printed_claims_ratio", abs(pr - r) <= max(.6, .01 * abs(r)), f"{cid} {c}: printed {pr:.1f}, claims / earned premium {r:.1f}")
        # the tables against each other
        rel = [("gross = direct + inward", "gross", ["direct", "inward"], [1, 1]), ("uw = earned - incurred - commission - expenses", "uw", ["earned", "incurred", "commission", "expenses"], [1, -1, -1, -1])]
        for lab, left, right, sign in rel:
            if left in T and all(r in T for r in right):
                for cid in T[left]:
                    for c in CLASSES:
                        a = T[left][cid].get(c) or 0
                        b = sum(s * (T[r].get(cid, {}).get(c) or 0) for r, s in zip(right, sign))
                        check(p, lab, abs(a - b) <= max(5, .002 * abs(a)), f"{cid} {c}: {a:.0f} against {b:.0f}")
        if "revenue" in T:
            for m in ("direct", "inward", "net", "earned", "incurred", "commission", "expenses", "uw"):
                if m in T:
                    for cid in T["revenue"]:
                        a, b = T["revenue"][cid].get(m) or 0, T[m].get(cid, {}).get("total") or 0
                        check(p, f"revenue_account:{m}", abs(a - b) <= max(5, .002 * abs(a)), f"{cid}: revenue account {a:.0f}, class table {b:.0f}")
        missing = [m for m in ("gross", "direct", "inward", "net", "earned", "paid", "incurred", "commission", "expenses", "uw", "revenue", "pl") if m not in T]
        checks.append(dict(period=p, check="tables_found", result="pass" if not missing else "note", detail="missing: " + ", ".join(missing) if missing else "all 12"))
    write_csv(os.path.join(PROCESSED, "general_by_class.csv.gz"), byclass)
    write_csv(os.path.join(PROCESSED, "general_accounts.csv.gz"), accounts)
    write_csv(os.path.join(PROCESSED, "general_printed_totals.csv"), printed)
    write_csv(os.path.join(VALIDATION, "general_checks.csv"), checks, ["period", "check", "result", "detail"])
    write_csv(os.path.join(VALIDATION, "general_unmapped_names.csv"), [dict(raw_name=a, period=b, table=c) for a, b, c in sorted(unmapped)], ["raw_name", "period", "table"])
    c = collections.Counter((k["check"], k["result"]) for k in checks)
    print(f"general: {len(books)} workbooks, {len(byclass)} values by class, {len(accounts)} account values, {len(unmapped)} unmapped names")
    for k in sorted({a for a, _ in c}):
        print(f"  {k}: " + ", ".join(f"{n} {r}" for (a, r), n in sorted(c.items()) if a == k))
    return 0


if __name__ == "__main__":
    sys.exit(main())
