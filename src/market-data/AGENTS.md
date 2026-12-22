# Market-data rules

- Every write-capable collector run appends one best-effort row to private `collection_attempts`; logging must never fail a collection, so a missing row means the scheduler never started it.
- The after-close `--audit` pass only fills and verifies bars for the existing retained list; it never re-scores or edits the list, because baselines may already include that session.
- The static page reads live status from the API, then directly from the public `collection_status` summary via `public/data/live-source.json` (publishable key only), then the dated snapshot.
