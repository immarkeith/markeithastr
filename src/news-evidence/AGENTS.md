# Shared news evidence
- This is an owner-controlled CLI library, never an app runtime or AI service: all seven departments reuse private saved articles.
- Preserve publication, revision and first-seen timestamps separately; content revisions append records and never imply historical availability.
- Provider quotas come from protected diagnostic observations or cited published limits; unknown limits never mean unlimited. `limit-keeper.ts` gates every Alpaca News and Finnhub request, preserves reserved Alpaca capacity, honors Retry-After and never raises a saved limit; observations do not expire automatically.
- Finnhub is active on its own limit, paced below it, and is supplemental: fixed department lists, newest articles only, so it never proves a date range complete.
- Daily news requires the actual same-day SIP completion marker after 4:30 PM Eastern; weekend lookbacks use the exchange calendar. Never compete with active price/recovery jobs.
