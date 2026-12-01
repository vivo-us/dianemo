# CLAUDE.md

Guidance for Claude Code when working in this repository.

## Project overview

**dianemo** is a TypeScript library that hosts outbound HTTP clients sharing one API rate limit
across every process that spends it. It publishes two packages to npm, versioned independently:
`@dianemo/core` (the handler, clients, plugin system, backend contract and in-memory backend) and
`@dianemo/backend-redis` (the Redis backend). Vendor integrations are published separately from
[dianemo-plugins](https://github.com/vivo-us/dianemo-plugins). Read [README.md](README.md) first;
its _Current state_ section lists what is done and what is not.

## Layout

| Path                          | Holds                                                                                                                                                  |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `packages/core/src/`          | `index.ts` (`RequestHandler`, the public entry), `client/`, `request/`, `utils/`, `errors.ts`, `plugin.ts`                                             |
| `packages/core/src/backend/`  | The `DianemoBackend` contract (`types.ts`), the memory backend, and the helpers both backends share, exported as `@dianemo/core/backend`               |
| `packages/backend-redis/src/` | The Redis backend: `index.ts`, then `ops/` and `lua/`, one file per backend section                                                                    |
| `test/`                       | The Vitest suite for both packages; `conformance.test.ts` runs against every backend                                                                   |
| `type-tests/`                 | Type-level tests compiled by `npm run check`                                                                                                           |
| `bench/`                      | Benchmark scenarios (`npm run bench`, [docs/benchmarks.md](docs/benchmarks.md))                                                                        |
| `docs/`                       | The manual; `design-notes.md` holds maintainer reasoning, `proposals/` the design proposals                                                            |
| `assets/`                     | The README banner and logo                                                                                                                             |
| `scripts/`                    | `sort-imports.ts`, `check-licenses.ts`, `check-pack.ts`, `check-readme-examples.ts`, `release-versions.ts` (shared; change them in the standards repo) |
| `.github/workflows/`          | CI, version-plan check, version-bump PR, publish, PR labels                                                                                            |
| `.nx/version-plans/`          | Pending version plans                                                                                                                                  |

## Key conventions

- This repository follows the
  [VIVO coding standards](https://github.com/vivo-us/vivo-coding-standards).
- ESM only, TypeScript strict, `.js` extensions on relative imports.
- Imports sorted by length (`npm run sort-imports`); Prettier; `import type` for types; no `any`.
- `engines.node` is a minimum (`>=22`), so don't use APIs newer than Node 22.
- Every change to a published package needs a version plan; breaking changes are `major`.
- Comments follow the `comments` skill, including its dianemo section.
- **The two backends must stay semantically identical.** A change to what a backend operation
  means changes both, and `test/conformance.test.ts`, run with Redis, proves it. Both
  implementations repeat `DianemoBackend`'s section order (store, locks, pub/sub, admission, token
  bucket, several budgets, concurrency, queue, freeze/thaw, instances, lifecycle). Put a new
  operation in the matching section of each. The argument is in
  [docs/design-notes.md](docs/design-notes.md#two-backends-one-contract).
- Arithmetic both backends need lives once in `core/src/backend/` and is exported on
  `@dianemo/core/backend`, never from the root `index.ts`, which is the host's API.
- **An error's `code` string is public API.** Hosts duck-type on `statusCode` and `code`, so a
  renamed code is a breaking change. Codes are `snake_case`, one per distinct failure. Errors about
  the handler's own state extend `RequestHandlerError`.
- A change to the Redis key layout is a rolling-deploy hazard: replicas metering different keys
  can send at up to twice the agreed rate. Say so in the version plan and the PR.
- `export function name()`, not `export const name = () =>`. Assign an `await` before reaching into
  it, never `(await x).prop`. Name structural types used in a signature rather than inlining them.

## Local development

```sh
fnm use && npm ci
docker run -d --rm -p 6379:6379 redis:7-alpine
npm run build
REDIS_URL=redis://localhost:6379 npx vitest run --typecheck
```

The `dev` skill lists every command and the pre-PR checks; the `test` skill says where a test goes.

## What not to do

- Don't call a change verified from a run without `REDIS_URL`: about half the suite, including the
  Redis half of `conformance.test.ts`, never runs, and nothing reports it as skipped.
- Don't run `npm test` alone before pushing: it omits `--typecheck`, which CI runs.
- Don't change one backend's semantics without the other.
- Don't add runtime dependencies without need; each one ships to every consumer and must pass the
  license check. Core must stay usable without `ioredis`.
- Don't publish by hand, and don't name a branch `chore/release-…`: that prefix is what the
  version-plan check skips and what `publish.yml` releases from.
