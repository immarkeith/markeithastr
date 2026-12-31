# Independent fifteen-minute timer
December 30, 2026. Owner setup, about five minutes, $0.

## Why
GitHub's scheduler starts runs hours late or not at all. Recorded start times (Eastern) of the fifteen-minute job:

| Day | Started during market hours | First start |
|---|---|---|
| Dec 28 | 0 | 6:08 PM |
| Dec 29 | 1 (a second came at 4:09 PM) | 3:35 PM |
| Dec 30 | 0 (two were created, at 2:59 and 3:41 PM, and waited for a machine until 6:46 PM) | 6:46 PM |

Each run itself takes one to three minutes. ASTR now needs only one start a day, because that run follows the whole session by its own clock, but on days like these even that one start can come too late. A timer in the owner's own Supabase database is exact and does not depend on GitHub.

## What it does
Every fifteen minutes in market hours, Supabase calls `https://markeithastr.vercel.app/api/market-data/intraday`. If GitHub already collected the interval it does nothing. Otherwise it saves every completed live (IEX) bar of the day that is missing. The exchange calendar decides holidays and early closes. It never places orders.

It covers live prices only. The consolidated (SIP) intervals and researcher updates still run on GitHub, and catch up from saved intervals as soon as a GitHub run starts.

## Setup, after this version is live on Vercel
1. In Vercel, open the ASTR project, then Settings, Environment Variables, and copy the value of `CRON_SECRET`. It is the one the daily backup already uses.
2. In the owner's Supabase project (the one GitHub fills), open SQL Editor, paste the block below, replace `PASTE_CRON_SECRET_HERE`, and run it once.

```sql
create extension if not exists pg_cron;
create extension if not exists pg_net;
select vault.create_secret('PASTE_CRON_SECRET_HERE', 'astr_cron_secret');
select cron.schedule('astr-live-pull', '5,20,35,50 13-21 * * 1-5', $$
  select net.http_get(
    url := 'https://markeithastr.vercel.app/api/market-data/intraday',
    headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'astr_cron_secret')),
    timeout_milliseconds := 290000);
$$);
```

Never paste the secret into a chat or commit it to GitHub.

## Check
In market hours, wait for the next :05, :20, :35 or :50 and run:

```sql
select status_code, content, created from net._http_response order by created desc limit 5;
```

`200` with `success` or `skipped` is correct. `401` means the secret does not match. `404` means this version is not on Vercel yet.

## Turn off
```sql
select cron.unschedule('astr-live-pull');
```
