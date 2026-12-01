# Working-search gap (2026-11-12)

Gap tree: `origin/main` `3ec6d8f00643c3389bc1f36d9e376a8dcb1de50f`.

Success rows S1-S20 and the shared IN / `_search-done` / hasresults / no-results pins are met. This note parks only the gaps.

Amazon Creators is usable. #5139 acceptance met 2026-12-01: live IN amazon.json with products greater than 0 on redqueen direct worker invoke (see issue #5139 comment; no DLQ redrive). Kelkoo credentials stay #5058.

Hold ids stay dark: bol, aliexpress, avantlink, flexoffers, admitad.

| issue | slice |
|------:|-------|
| #5315 | Catalog POST /search 200 skips a source with no queue URL and returns skipped |
| #5316 | Agent search 202 body includes skipped |
| #5317 | Amazon worker with one product writes one IN file |
| #5318 | CJ worker with one product writes one IN file |
| #5319 | Etsy worker with one product writes one IN file |
| #5320 | Kelkoo worker with one offer writes one IN file |
| #5321 | Phase-4 index already-enabled list matches the registry |
| #5322 | Provider shortlist example matches the registry |
| #5323 | Release checklist stay-dark box names the hold ids |
| #5324 | v0.1 DoD D7 matches the market-hold list |
| #5325 | Record v0.1.0 checklist evidence without cutting a git tag |
| #5326 | smoke-deploy accept asserts amazon is enqueued |

Park process: #5314. Mirrors: `docs/fr/FR-5315.md` through `docs/fr/FR-5326.md`.
