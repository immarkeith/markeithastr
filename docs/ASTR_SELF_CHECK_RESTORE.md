# Restore the November 29 Self-check

Reference: 6c8302b61b1c2edfcd8c6913d520e7b3f2addd5a, src/routes/notifications.tsx, the Self-check section. Preserves the layout, recent timestamps, Healthy / Problems found, nothing wrong / fixed N / N problems. The current static app has no owner-authenticated browser mutation; Run check now performs a real read-only check and does not write or trigger a repair. The existing protected timer and daily backup perform the authorized recovery; the health engine records those results. The old broker, trade settlement, and old-schema repair code is intentionally not restored.

Scope: verifies the SPY market reference intervals using the saved exchange calendar and records a repair only when an overdue reference-bar key was absent before recovery and present in verified storage afterwards; newly collected routine bars do not count as repairs. It does not certify every stock, researcher, API quota, archive, or screening audit. Those independent checks are still separate work. No new market data provider calls or deletions are introduced.

## Activation
1. Review and test this branch (bun run build; bun test). Apply the system_self_checks migration to the owner database using the existing Drizzle migration process. Deploy to Vercel.
2. Existing astr-live-pull timer already calls the protected intraday route. It will now record checks after each eligible live timer call, including already collected intervals. The daily backup also records its results. Confirm these live checks actually appear.
3. To restore hourly off-market checks, use the already configured astr_cron_secret in Supabase Vault. Run once in SQL Editor after the migration and deployment. No new secret:
```sql
select cron.schedule('astr-self-check-hourly', '0 * * * *', $$
 select net.http_get(
   url := 'https://markeithastr.vercel.app/api/market-data/self-check',
   headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'astr_cron_secret')),
   timeout_milliseconds := 30000
 );
$$);
```
The hourly handler skips open-market hours so the live timer remains the primary trigger. Check Settings and HTTP responses. Unauthenticated callers cannot run the protected route. History is server-mediated and returns only predetermined status messages, counts and timestamps, not credentials, raw errors or market rows.
