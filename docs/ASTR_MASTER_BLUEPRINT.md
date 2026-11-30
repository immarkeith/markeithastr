# ASTR — Master Blueprint (Clean-Slate Rebuild)

Source of truth: Markeith's own words from the ChatGPT and Lovable conversations
(July–November 2026). When an earlier idea conflicts with a later one, the most
recent one wins.

## 1. Purpose
"I wanted the bot to look at as many stocks in the NYSE market and use the formula
to assume if a stock is trending positively and buy the best one, then sell later
that day before market closes." (Aug 5, 2026)

ASTR has two engines:
- **Live engine** — one real same-day trade per day through Alpaca. Never holds overnight.
- **Research engine** — researchers do math only. No paper orders. They read the
  same shared market data, score stocks, and log picks and results.

## 2. Platforms and cost
- Runs on GitHub, Vercel and Supabase only, plus free data sources. $0 per month.
- Must never depend on Lovable, Replit, Base44 or Bolt to run (they may be used as build helpers).
- The AI Engineer is a separate project, built and perfected on its own, integrated later.

## 3. Daily cycle (Eastern Time)
1. 9:30 market opens.
2. ~9:35 scan: price $5–$200, average daily volume over 500k.
3. Lead Researcher picks the top consensus stock; Skeptic challenges it; safety checks run.
4. One real buy. Hard stop monitored during the day.
5. 3:45 mandatory sell — nothing held overnight.
6. After close: researchers score the day against real closing prices and log results.

## 4. Researchers
1. Trend  2. Contrarian  3. Consistency  4. Growth  5. Risk
6. Lead — combines the specialists' scores into the one pick.
7. Sports, Entertainment & Events — maps games, concerts, films and sponsorships
   to parent companies. Findings stay hypotheses; cannot change live rules without approval.
8. BYOB (Build Your Own Brain) — learns stocks the user assigns (e.g. NVDA, AMD, DELL),
   its own best settings and holding period per stock, 0–100 score.
- **Skeptic is not a stock picker.** It is a challenger/audit step that stress-tests conclusions.

## 5. How researchers learn
- During the initial backtest each researcher explores variations of its own formula,
  keeps what works, and records "What Doesn't Work".
- Each works independently; none copies another's formula.
- Formulas keep upgrading during future testing, with protected validation data
  and a baseline to beat before any change is promoted.
- When a new stock is found, ASTR pulls its full history back to 2020 and backtests
  it as if it had been monitored for years.
- Only real data counts. A verified non-listing is not "missing data".

## 6. Data
- One daily pull with the live Alpaca key, stored once, shared by all researchers.
- Historical prices backup: `daily_bars.csv.gz` — 3,247,828 rows, 2,417 tickers,
  2020-07-27 to 2026-11-25. Columns: ticker,bar_date,open,high,low,close,volume.
  First rebuild step is loading it back and verifying those counts.

## 7. Screen and look
- Dark mode, NASA-inspired astronomy theme, moon/asteroid logo, thick lettering.
- Fixed top header with the ASTR mark; ticker tape scrolling left to right at 0.75× speed.
- Content on the dark canvas, no card clutter; ⓘ buttons open explanations.
- Floating arrow bottom-right that smoothly scrolls back to the top.
- Green/red circuit-breaker switch to stop live trading.
- Two graphs per researcher: pick accuracy and strategy performance.
- Push notifications to iPhone for buys and sells.

## 8. Safety rules (never broken)
- Only the live engine can place orders; research never can.
- Never hold overnight. Daily loss lockout.
- Real evidence only.

## 9. Rebuild order — perfect each step before the next
1. Clean foundation + load and verify the price history.
2. Daily market data pull.
3. Researchers' math, scoring and logging (then backtest and learning).
4. Live trading with safety rules.
5. Dashboard.
6. Sports/Events researcher and BYOB as their own verified modules.
