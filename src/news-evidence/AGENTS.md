# Shared news evidence
- This is an owner-controlled CLI library, never an app runtime or AI service: all seven departments reuse private saved articles.
- Preserve publication, revision and first-seen timestamps separately; content revisions append records and never imply historical availability.
- Provider quotas come from protected diagnostic observations or cited published limits; unknown limits never mean unlimited. `limit-keeper.ts` gates every Alpaca News and Finnhub request, preserves reserved Alpaca capacity, honors Retry-After and never raises a saved limit; observations do not expire automatically.
- Finnhub is active on its own limit, paced below it, and is supplemental: guaranteed department lists plus a bounded ranked queue, newest articles only, so it never proves a date range complete. `queue.ts` keeps full scores in separate version lanes; private append-only checkpoints advance only after a complete batch, and a failed batch is retried.
- SEC filings (`sec.ts`) are metadata and links only, for the approved forms; documents are fetched only on demand, and the declared contact email is required by SEC.
- TheSportsDB (`sports-schedule.ts`) is paced at half its published limit because it refuses requests below it, and its three-game free cap means it never proves a day complete. It is stored apart from `sports_events`, because those rows steer automatic Sports discovery.
- Any 429 waits, halves the worker's pace for the rest of its run and allows one retry; the pace is never raised automatically.
- Daily news requires the actual same-day SIP completion marker after 4:30 PM Eastern; weekend lookbacks use the exchange calendar. Never compete with active price/recovery jobs.
