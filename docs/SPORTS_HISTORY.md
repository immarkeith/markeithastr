# Sports historical evidence starter

## What is implemented

The standalone `sports:history` CLI validates a reviewed JSON bundle, then optionally
appends cited source snapshots and facts to existing private Sports categories. All
records are preflighted for collisions before writes. Exact retries retain the first
stored discovery time; changed evidence requires a new revision key. A partially
interrupted import resumes without duplicating already saved rows.

The initial `data/sports/history-starter-v1.json` contains **8 sources and 11 facts**:

- Four official NFL milestones: Super Bowl LV (2021-02-07), LVII (2023-02-12),
  LVIII (2024-02-11), and LX (2026-02-08). Game results are not required.
- Disney and ESPN identity observations, and the fiscal-2021 disclosure that Disney
  owned 80% of ESPN. This is a fiscal-year-end snapshot, not an inferred acquisition
  date or permanent ownership interval.
- An NFL identity and an observation of the March 18, 2021 ESPN/NFL media agreement.
  Announcement date, operative season, and individual Super Bowl rights are distinct.
- The Paramount merger-successor transition **PARA → PSKY, August 7, 2025**, and the
  same-company Callaway rename **MODG → CALY, January 16, 2026**. Original bars are
  not renamed, spliced, converted, or removed. Earlier listing starts remain unknown.

Each source includes its official URL and a captured supporting excerpt. The Paramount
and Callaway sites refused direct retrieval (HTTP 403); their official press-release
excerpts were verified through search and are explicitly marked `search_excerpt`, not
represented as downloaded originals. No API key or paid account is needed.

## Availability gate

Publication timestamps are stored when supported, but current pages can have changed
since their original publication. The 2021 NFL overview even exposes inconsistent
2010 publication metadata, which was rejected. **All starter facts currently have
unknown historical availability and are therefore ineligible for trading-signal
replays.** Authentic event dates alone do not prove when a researcher could have known
them. Recover historical publication/announcement evidence in later revisions before
admitting facts into the replay.

`availableAsOf` distinguishes retrospective reconstruction from prospective discovery.
Unknown availability is excluded, and prospective eligibility also checks actual
first-seen time. The importer never invents an announcement timestamp or midnight
event time. Date-only events use `America/New_York` calendar dates, not fake UTC
occurrence instants.

## Commands

Validate without credentials or writes:

```sh
bun run sports:history --file data/sports/history-starter-v1.json
```

Append the reviewed starter with existing service credentials and an explicit budget:

```sh
bun run sports:history --file data/sports/history-starter-v1.json --write --budget-bytes 500000000
```

Repeat the same command to verify zero additional inserts. Database storage is checked
for each append; reaching the budget pauses rather than deletes data. No schema change,
browser access, broker calls, automatic schedule, or graph is introduced.

## Verification on December 5, 2026

- Real import appended 19 records (8 source snapshots and 11 facts); a repeat appended
  zero and verified all 19 existing records unchanged.
- All 11 facts were read back and compared with their reviewed snapshots.
- Saved totals: 19 events (15 previous game samples + 4 milestones), 5 entity records,
  2 relationship observations, and 10 evidence records (2 previous + 8 new).
- Holdings and daily P&L remain at zero; no market-data writes or cleanup ran.
- Database measurement: 469,052,563 bytes, below the explicit 500,000,000-byte budget.

## Still needed before the P&L graph

1. Complete official multi-league milestone coverage and point-in-time availability.
   A 15-game source cap does **not** guarantee marquee-event coverage.
2. Expand cited company/brand relationships into verified operative validity intervals,
   complete predecessor listing histories and validate ticker-price coverage. Shared
   identity helpers do not yet constitute an automatic cross-researcher SEC crawler.
3. Build four controls: own history, broader market, contemporaneous peers, matched
   non-event periods; record earnings/news confounders. Association is not causal proof.
4. Test discovered company/context horizons, ATR-based exits and separate trailing
   momentum variables. No universal 3% stop or mandatory holding contract.
5. Reconcile a small chronological mathematical replay, preserving evaluations,
   holdings, methodology versions and immutable daily P&L before a longer run.
6. Build the P&L-only graph after results are verified and its visual design is supplied.
## Marquee calendar v2 (December 5, 2026)

`data/sports/history-calendar-v2.json`: 61 date-only milestones across NFL, NBA, MLB,
NCAA, NHL, WWE, horse racing and the Olympics (2021–2026), each linked to one of 57
per-event reference articles. `scripts/build-sports-calendar.py` only admits a date whose
string appears in its downloaded article text (raw pages fetched into `/tmp/w`).
These are secondary sources (`search_excerpt`) pending official confirmation;
availability stays unknown. Imported 118 records; a repeat appended zero.

Not yet added: the commercial deals (NBA 2024, MLB 2021, NHL 2021, Olympics 2036,
March Madness, TKO/Paramount) and the proposed SEC/announcement `available_at`
timestamps. Those were drafted from memory in chat; each needs a retrieved source
before import, per the cited-relationship rule.
