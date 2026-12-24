# Kenya Life Insurance Data (and non-life)

Every Kenyan insurer's business, life and non-life, quarter by quarter, rebuilt from the Insurance
Regulatory Authority's (IRA) published statistics. Renamed, merged and acquired companies are kept
on one continuous line, with a dated, sourced note for every change.

The method follows Marion Peter's general-insurance work
([ira-kenya-data](https://github.com/maidenpeter/ira-kenya-data)): trace every figure to its file,
sheet and row; check company rows against IRA's printed totals; read each company across quarters;
and tie every name IRA has printed to one stable id. Peter's repository has no licence file, so
none of its code is copied here; the pipeline is written fresh for the life tables.

## What you get

| File | What it holds |
|---|---|
| `data/processed/life_consolidated.xlsx` | The consolidated file for Excel: full-year figures per company and per continuity stream, market quarterly series, name map, corporate events, quality flags |
| `data/processed/life_annual_by_stream.csv` | Full-year (Q4 year-to-date) gross premium, profit, premium mix, share and rank per continuity stream |
| `data/processed/life_annual_by_company.csv` | The same per legal reporting entity |
| `data/processed/life_panel.csv.gz` | Every life value IRA printed, on stable company ids, with single-quarter figures and how each was derived |
| `data/processed/life_long.csv.gz` | The raw extraction, exactly as printed, with source file, sheet and row |
| `data/processed/general_annual_by_company.csv` | Non-life: full-year premium, claims, commission, expenses, underwriting result, profit and ratios per insurer and reinsurer, 2016–2025 |
| `data/processed/general_by_class.csv.gz` | Non-life: every value IRA printed by insurer, class of business and quarter: gross, direct, inward, net and earned premium, claims paid and incurred, commission, expenses, underwriting result |
| `data/processed/general_accounts.csv.gz` | Non-life: revenue account and profit and loss lines per insurer and quarter |
| `data/processed/claims_settlement.csv` | IRA's quarterly claims settlement statistics for long-term and general (liability, non-liability) business: each insurer's claims open at the start, reported, paid, declined, closed as no claim and still open, in numbers and (from Q4 2022) amounts |
| `data/processed/claims_declined_reasons.csv` | IRA's reasons for declined claims by insurer (not covered, lapsed, unpaid premiums, non-disclosure, time barred, missing documents, other), number and amount in KSh. IRA filled the table only for Q1 2022 and Q2 2023; the empty quarters are listed in `validation/claims_checks.csv` |
| `data/processed/registered_insurers.csv` | Every insurer, reinsurer and microinsurer IRA registered, by year (2015–2026), with its type and, for 2019, 2025 and 2026, its authorised classes |
| `data/processed/register.csv` | The full register of companies by year: insurers, reinsurers, brokers, medical insurance providers, adjusters, assessors, surveyors, investigators and others, with the source of each name |
| `validation/SUMMARY.md` | What was checked, what passed, and which tables were found each quarter |
| `site/index.html` | The explorer page, published to GitHub Pages |

All money is in **KSh thousands, year to date, unaudited**, as IRA publishes it.

## The explorer

The explorer is published on GitHub Pages at `https://willmanyonga.github.io/kenya-life-insurance/`.
It has:
- headline tiles for market premium, growth, number of insurers, top-5 share and market margin;
- the Deloitte *East Africa Insurance Report 2023* views, updated to any window you choose: premium CAGR against average profit margin, with bubbles sized by premium; and the top life insurers by gross premium for the last two years;
- market premium by year;
- a single-company view showing every entity in its continuity line and the corporate events, with sources.

Premium can be shown in KSh or US$. The US$ rates are in `config/fx_kes_usd.csv` (yearly averages; 2024 and 2025 from the World Bank, whose series matches the earlier years).

## Life pages

A **Life / Non-life** switch sits above the tabs. The life side has:

| Tab | What it shows |
|---|---|
| Overview | Market tiles, or one insurer's when the Insurer filter is set; an underwriting-margin view (top insurers by premium, loss or profit against 100% combined, with a count of loss-makers, for any business line); profit bridges (waterfalls); both for the To year, the From–To years added together, or the latest quarter; the Deloitte views (premium CAGR against margin, top 10 by premium); premium by year; one company |
| Claims by business line | Loss ratio, paid-out ratio or cost ratio for individual life, group life, credit life, annuities, pensions and investments: market and highlighted insurer over time, a snapshot for any quarter (year to date) against the same period a year earlier, cumulative ratios for any window, the 12 biggest writers of each line against the line's average and 100 (in the style of Kwanusu's class charts), and a heatmap of the largest insurers against the market |
| Market share | Share of gross premium and rank by year, the highlighted insurer's share of each business line, and the biggest share movers |
| Business mix | The market's premium split by business type each year, and each large insurer's mix |
| Insurer profile | A one-page card for any insurer and quarter: premium, rank, share, growth, ratios against the market, life fund, profit, profit bridges for the snapshot quarter or the cumulative years, what it writes by line, and a peer table |

| Claims settlement | IRA's claims settlement statistics: the market's and the median insurer's payment ratio each quarter, claims reported and still open, delays (quarters needed to clear the open claims), average claim paid, every insurer's payment ratio for a chosen year against the median, and where each insurer's open claims went in a chosen quarter; then a declined-claims section: declines each quarter (the highlighted insurer against the rest of the market), the share of open claims declined, who declines most in a chosen year (count, share of the market's declines, rate, amount), and why claims are declined |
| Country profile | Life and non-life together, any year from 2016 against the year before, in KSh and US$: World Bank indicators, penetration and density, market structure, premium by class and every insurer's premium. Also in [COUNTRY_PROFILE.md](COUNTRY_PROFILE.md) and `data/processed/country_profile.csv`; built by `tools/country_profile.py` from `reference/country_facts.csv`, which needs one new row a year |
| Insurers and reinsurers | Every insurer and reinsurer registered each year, or one type or the life insurers and reinsurers alone, with the count by year against IRA's, each life company's name in the explorer, its authorised classes where the licence list gives them, entries and exits, and (on request) every company against every year |
| Brokers and other firms | One type at a time: brokers, reinsurance brokers, medical insurance providers, bancassurance, loss adjusters, claims agents, motor assessors, surveyors, risk managers and investigators by year, with IRA's count; agents as numbers only |

**Claims settlement.** IRA publishes each insurer's claims movement every quarter in a separate workbook: claims open at the start, plus claims reported and revived, equals claims paid, declined, closed as no claim and still open at the end. The payment ratio is IRA's: claims paid in the quarter ÷ claims open in the quarter. Over a year it is pooled quarter by quarter. Insurers are compared only where they had at least 50 claims open. IRA did not publish claims workbooks for Q1–Q3 2021 or Q1–Q2 2022, so those quarters are gaps. A count far above the same insurer's usual quarters (for example Kenyan Alliance's 774,075 claims paid in Q1 2023, against about 1,100) is kept in the CSV but flagged and left off the site; `validation/claims_checks.csv` lists every flag and check. The reading of IRA's column headings follows Maiden Peter's [ira-kenya-data](https://github.com/maidenpeter/ira-kenya-data).

**The register.** Insurers and reinsurers come from the directory in each IRA annual report (2015–2018 and 2020–2024; the 2023 directory is printed as a picture, so it was read by eye) and from IRA's licence lists for 2019, 2025 and 2026. The 2019 and 2023 lists are kept in `reference/registry_manual.csv`. Rows the reader could not read whole are corrected in `reference/register_corrections.csv`. IRA's own count each year is kept as a check (`validation/registry_counts.csv`).

Brokers and the other licensed firms are in `reference/register_firms.csv`, from IRA's published lists and the Kenya Gazette: brokers for 2016–2018, 2020, 2021 and 2023–2026; every type for 2018, 2025 and 2026; most types for 2020 (February 2020, no surveyors) and 2024 (February 2024, no reinsurance brokers or bancassurance). 2021 and 2023 have brokers, bancassurance and claims agents only. Several lists were issued early in the year, before all renewals, so they are shorter than the year-end count; the page does not compare a year whose list holds less than 85% of the published count. For 2019 and 2022 only the counts are available for these firms. Counts are in `reference/register_counts.csv`. Agents are counted, not named.

Renames are joined through `reference/register_aliases.csv`; correct it there if a link is wrong. To add a year, add rows to `register_firms.csv` and run `python -m kli.register && python tools/register.py`.

**Filled gaps (asterisk):** for a year with no published list of a type of company, a company is added when it is on both the last list before the gap and the first list after it. These rows have the basis `filled` and carry an asterisk in the explorer. Gaps longer than two years are left empty; the limit is in `reference/register_options.csv`. A firm that joined or left inside the gap is missing, so the filled number is a minimum. An insurer left off a published list is also added if it reported figures for that year and is in the data before and after. Filled rows are never used to work out who joined or left. Used for brokers and other firms in 2019, brokers and claims agents in 2022 and bancassurance in 2024.

**Profit bridges.** Two waterfalls, built insurer by insurer and then summed. The revenue-account bridge works for any business line: net premium and fees, less benefits, net commission and management expenses, gives the underwriting result; add net investment income; the increase in the life fund is the balancing step to the surplus IRA prints as transferred to profit and loss. The profit-and-loss bridge is company level and follows IRA's layout: before 2024 it starts from the revenue-account surplus; from 2024 it follows IFRS 17 (insurance revenue, service expense, reinsurance, investment income less insurance finance expense). An "other items" step closes each bridge to the printed profit, and years either side of 2024 are not added together. Where IRA printed no investment income on a large life fund (e.g. SanlamAllianz Life, H1 2026), the page says so.

**Definitions:** all figures come from IRA's class revenue accounts (KSh thousands, year to date). Every ratio is a sum over a sum, so a cumulative ratio weights the larger years more. Sanlam Allianz Life is highlighted by default.

| Measure | How it's calculated | Notes |
|---|---|---|
| Loss ratio | claims ÷ net premium | IRA's claims appear to be net of reinsurance. For annuities, pensions, investments and the total, the numerator is all benefits paid. |
| Paid out per KSh 100 | (claims + surrenders + bonuses + annuities) ÷ gross premium | |
| Cost to run per KSh 100 | (net commissions + management expenses) ÷ gross premium | |

These reproduce Kwanusu's published Q2 2026 life table exactly (for example, Britam: 49.0 paid out, 10.6 cost, KSh 212.1bn fund, +11.7%).

**Excluded returns:** a company's figures are left out where IRA printed a zero (not filed), or an isolated spike that is out of line with the quarter before and with the same quarter a year either side. The Equity Life Q4 2023 return is one example: KSh 14.8bn against KSh 2.1bn at Q3. Both kinds are listed in `validation/quality_flags.csv`.

## Non-life pages

| Tab | What it shows |
|---|---|
| Overview | Market premium, growth, concentration, claims and combined ratio; the split of each KSh 100 of earned premium; largest insurers; growth against underwriting margin; every business line. US$ option |
| Business lines | Claims ratio by class over time, market against one insurer; insurers by class; what each insurer writes |
| Market share | Share over time, league table with places moved, concentration, share of each class |
| Insurer profile | One insurer's premium, ratios, classes, underwriting result, profit, name history and returns to treat with care |
| Underwriting result | Premium to underwriting result step by step, by class and year; margin by insurer; investment income and profit |
| Claims settlement | As on the life side, for liability and non-liability claims |

Filters cover period, business line, insurers or reinsurers, and whether merged companies are joined or shown separately.

**How it is built.** `src/kli/general.py` reads the general tables of every quarterly workbook (2017 full year from the annual workbook); `src/kli/generalsite.py` prepares the site. Names and mergers are in `reference/general_names.csv`, `general_companies.csv` and `general_events.csv`. Ratios are claims incurred, net commission and management expenses over net earned premium, all net of reinsurance.

**Checks** (`validation/general_checks.csv`): class totals, IRA's printed totals, the class tables against the revenue accounts, underwriting result recomputed, and IRA's printed claims ratios recomputed. Known differences, all in IRA's files:
- Q4 2024: IRA's insurer totals leave out Turaco and Star Discover Micro (KSh 0.23bn).
- Q2 2024: the gross premium table is out of date for Geminia, Kenya Orient and Monarch; direct plus inward is used on the site. Nine total claims ratios are misprinted.
- Q2 2026: commission by class disagrees with the revenue account for 28 companies; company totals use the revenue account.
- Continental Re (Q2–Q3 2019, Q1 2021) and Kenya Re (Q4 2025–Q1 2026): direct and inward premium swapped between tables; the total is unaffected.

**Gaps.** No Q1 or Q2 2017 workbook. Net and earned premium, commission and expenses by class start in Q3 2017 (commission and expenses are missing again for Q4 2017). IRA's underwriting result by class is not printed for Q2 2025 or from Q4 2025, so it is calculated. Profit moved to IFRS 17 in 2024. Quarters where IRA printed nothing for an insurer (for example Jubilee Allianz General for 2024) are in `validation/general_return_flags.csv`; growth is not shown across them.

**Mergers.** Joined view: SanlamAllianz General = Sanlam General (Gateway) + Jubilee Allianz General + Allianz Kenya + Jubilee Insurance's non-medical business to 2019; Jubilee Health = Jubilee's medical business; MUA = Phoenix + Saham. Saham into MUA is inferred from the figures.

## Keeping it up to date

Nothing needs to be done by hand in a normal quarter. `.github/workflows/refresh.yml` runs on the
6th and 21st of every month. It:

1. downloads any file in `config/sources.csv` that is not yet in `data/raw/`;
2. tries IRA's usual web addresses for the next quarter and adds the workbook if it has been published;
3. rebuilds and validates every table, then commits the result;
4. republishes the explorer.

If IRA prints a company name the crosswalk does not know, or changes a layout the reader cannot
follow, the run stops and opens a GitHub issue that lists the problem. See `docs/updating.md` for
the two-minute fixes.

You can also run it locally:

```bash
pip install -r requirements.txt
./run_all.sh            # download + build
./run_all.sh --offline  # rebuild from files already in data/raw
python -m pytest -q tests
```

## What `config/scope.csv` controls

Which segments of the claims settlement statistics and the register of companies are written to `data/processed/` and the site. Life, general and (for the register) reinsurers are published. The non-life accounts are always published by `kli.general`.

## Following a company through its name changes

`reference/name_patterns.csv` maps every spelling IRA prints to a company id.
`reference/life_companies.csv` groups those ids into continuity streams.
`reference/corporate_events.csv` records the dated event behind each change, with a source link.
Examples already seeded:

- Barclays Life Assurance Kenya → Absa Life Assurance Kenya (10 Feb 2020) → First Assurance Life (2026)
- UAP Life Assurance → Old Mutual Life Assurance Kenya (May 2022), which absorbs the Old Mutual Life Assurance Company closed fund
- Metropolitan Cannon Life → Cannon Life Assurance after Momentum Metropolitan's 2022 exit
- Pan Africa Life → Sanlam Life → Sanlam Allianz Life Insurance (Kenya) (Nov 2025)
- ICEA Life → ICEA LION Life Assurance; CfC Life → Liberty Life; Shield Assurance → Prudential Life

`validation/name_timeline.csv` shows every printed name with the first and last year it appears,
so each link can be checked against the data.

## Coverage

IRA's quarterly workbooks run from Q4 2016 to the latest quarter. There is no Q4 2017 workbook, so
2017 comes from the 2017 annual statistics workbook. Before Q4 2016, and for 2015 as a whole, IRA
published only PDFs: the quarterly releases and the annual reports. Reading the 2015–2016 annual
report tables is the next step (see `docs/roadmap.md`).

## Status

Built from all 36 IRA quarterly workbooks from Q4 2016 to Q2 2026, plus the 2017 annual workbook:

- **Names:** 56 printed company names, all mapped.
- **Totals:** 15,519 of 15,546 printed totals reconcile. The rest are IRA printing issues, listed in `docs/known_issues.md`.
- **Classes:** all 1,020 class splits add to the company total.

Insurers' gross premium by year (KSh bn): 2016 73.1 · 2017 82.8 · 2018 87.3 · 2019 97.7 · 2020 102.1 · 2021 123.7 · 2022 140.8 · 2023 170.0 · 2024 191.2 · 2025 235.4.

Claims settlement: 33 IRA workbooks, Q1 2017 to Q2 2026 (none were published for Q1–Q3 2021 or Q1–Q2 2022). Long-term tables: 47 of 48 printed industry totals reconcile; 772 of 822 insurer movements balance (the rest are kept as printed and listed); every printed name is mapped.

Register: 2015–2026. Names found against IRA's printed counts are in `validation/registry_counts.csv` (insurers) and on the page (all types).

Still open:
- 2015–2016 from the annual report PDFs.
- Confirming the inferred First Assurance → Barclays Life transfer.
