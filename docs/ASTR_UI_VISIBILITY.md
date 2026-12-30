# ASTR visual review — reversible on/off list

Owner direction, December 30, 2026: keep the current ASTR and redecorate it using the November 29 snapshot (`6c8302b61b1c2edfcd8c6913d520e7b3f2addd5a`). Do not restore old backend logic, formulas, data, trading or AI Engineer functionality. Preserve current graph calculations, seven departments, ticker contents and data sources. This is presentation work, not a migration or a repair of collection/research execution.

| Item | Visibility | Where | Reason |
| --- | --- | --- | --- |
| AI Engineer navigation | OFF (hidden, not deleted) | `public/index.html`, `data-visibility="off"` | Owner does not want AI Engineer in the restored interface. |

No other feature has been switched off. A hidden item is not permission to remove its implementation or data or to change its runtime schedule. To restore this navigation link, remove its `hidden` and `data-visibility="off"` attributes. Add further entries only as the owner reviews each feature. Delete nothing until expressly approved. Existing historical code is available in Git; no legacy execution paths were copied.

Visual reference: `src/routes/__root.tsx`, `src/styles.css`, `src/components/MarketStatusBar.tsx`, `src/routes/lab.tsx`, `src/components/PnlChart.tsx`, and exact `public/astr-logo.jpg` from that commit. Port presentation into the current static frontend rather than reviving the old framework. Current header artwork scrolls with the page as in the reference; current live-status ticker appears directly beneath it. Research Lab retains its current seven-department navigation and data-backed graphs; subsequent content decisions remain owner review.
