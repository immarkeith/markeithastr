# Market-data rules

- Every write-capable collector run appends one best-effort row to private `collection_attempts`; logging must never fail a collection, so a missing row means the scheduler never started it.
- The after-close `--audit` pass only fills and verifies bars for the existing retained list; it never re-scores or edits the list, because baselines may already include that session.
- The static page reads live status from the API, then directly from the public `collection_status` summary via `public/data/live-source.json` (publishable key only), then the dated snapshot.
- Relative imports in `src/market-data/` and `api/` carry a `.js` extension: Vercel loads these files unbundled as ES modules, and an extensionless import crashes every function on load.
- `runIntraday` (`intraday-run.ts`) is the one collection path for the GitHub CLI and the Vercel backup (`backup-run.ts`); the backup only fills missing keys for recent sessions and never re-scores or edits the retained list.
- `archiveIntraday` (`intraday-archive.ts`) is the only code that deletes fifteen-minute bars: upload, download again, verify fingerprints and counts, record in `intraday_archives`, then delete only whole sessions older than `WORKING_WINDOW_DAYS` that still match the archive row for row; any mismatch blocks instead of deleting.
- Drive files are never edited: the CSV fingerprint is part of the file name, a session that gains bars is re-archived as a new file and the old one marked superseded.
- Drive access (`drive-client.ts`) uses the owner's own Google credentials directly; without them every archive run is a check that uploads, records and deletes nothing.
