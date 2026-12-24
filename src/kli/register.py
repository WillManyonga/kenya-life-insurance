"""Feeds the register of companies (tools/register.py) with the insurers.

Reads data/processed/registered_insurers.csv (written by kli.registry), applies
reference/register_corrections.csv (rows the reader could not read whole) and joins them to
reference/register_firms.csv (brokers and the other licensed firms, collected from IRA's lists and the
Kenya Gazette). Writes reference/register.csv, which tools/register.py turns into the explorer page.
"""
import os
import re
import sys

from .common import PROCESSED, REF, read_csv, write_csv
from .sitedata import names as stream_names

TYPE = {"long_term": "life", "liaison_office": "contact_office"}
COLS = ["iso3", "year", "as_at", "type", "name", "basis", "note", "source", "url", "explorer_name", "classes"]
REPORTS = "https://www.ira.go.ke/industry-reports/"


def main():
    names = stream_names()
    fix = {(r["year"], r["serial"], r["type"]): r["name"] for r in read_csv(os.path.join(REF, "register_corrections.csv"))}
    urls = {(r["kind"], r["year"]): r["url"] for r in read_csv(os.path.join(os.path.dirname(REF), "config", "sources.csv"))}
    out, src = [], {}
    for r in read_csv(os.path.join(PROCESSED, "registered_insurers.csv")):
        t = TYPE.get(r["type"], r["type"])
        name = fix.pop((r["year"], r["serial"], t), None) or re.sub(r"(?<=[a-z])- (?=[a-z])", "", r["name"])
        name = re.sub(r"\s*\(\s*now under statutory management\s*\)", "", name)
        kind = "registry" if "licen" in r["source"].lower() else "annual_report"
        url = urls.get((kind, r["year"])) or REPORTS
        src[r["year"]] = (r["source"], url)
        display = names.get(r["stream_id"] or r["company_id"], "")   # the name the explorer uses for the company
        out.append(dict(iso3="KEN", year=r["year"], type=t, name=name, basis="register", source=r["source"], url=url, explorer_name=display, classes=r["classes"]))
    for (y, _, t), name in fix.items():
        if y in src:
            out.append(dict(iso3="KEN", year=y, type=t, name=name, basis="register", source=src[y][0], url=src[y][1]))
    out += read_csv(os.path.join(REF, "register_firms.csv"))
    out.sort(key=lambda r: (r["year"], r["type"], r["name"].lower()))
    write_csv(os.path.join(REF, "register.csv"), [{c: r.get(c, "") for c in COLS} for r in out])
    print(f"register: {len(out)} rows written to reference/register.csv")
    return 0


if __name__ == "__main__":
    sys.exit(main())
