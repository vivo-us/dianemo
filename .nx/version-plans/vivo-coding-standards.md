---
"@dianemo/core": minor
"@dianemo/backend-redis": minor
---

Both packages now require Node 22 or later (`engines.node` was `>=20`); Node 20 reached its end of life in April 2026. The copyright holder in `NOTICE` and the `author` field are now VIVO, and the published tarball no longer includes the TypeScript sources under `src/`: it ships the compiled `dist/`, its type declarations, and the README, LICENSE and NOTICE. No API changed.
