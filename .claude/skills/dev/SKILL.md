---
name: dev
description: dianemo dev command reference. Use when installing, building, running tests, or running the pre-PR checks (format, import order, lint, types, licenses, package contents, version plan).
---

# dianemo Dev Commands

A library repository with two published packages: `@dianemo/core` in `packages/core` (the handler,
clients, backend contract and in-memory backend) and `@dianemo/backend-redis` in
`packages/backend-redis`. The only service anything needs is a Redis for the Redis-backed tests and
the README examples. There is no project CLI.

Everything is a root npm script, an Nx target from a package's `project.json` or `package.json`,
Docker Compose, or Prisma run inside the service package. Commands say which directory they run
from; "root" is the repository root.

## Setup

```sh
fnm use            # or nvm use; reads .nvmrc (Node 26 for development)
npm ci
```

`engines.node` is pinned to the LTS major for a service (`26.x.x`) and a minimum for a library
(`>=22`); a library's code uses no API newer than that minimum.

## Root Scripts

Every repository has these (standards 4.2, 4.6, 7.1):

| Script                                | Runs                                                                                                |
| ------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `format` / `format:check`             | Prettier                                                                                            |
| `sort-imports` / `sort-imports:check` | `scripts/sort-imports.ts`: single-line imports longest first, then multi-line                       |
| `lint`                                | ESLint                                                                                              |
| `check`                               | `nx run-many -t check` (`tsc --noEmit` per package) and `tsc -p tsconfig.scripts.json`              |
| `license:check`                       | Production dependencies against the license allowlist                                               |
| `build`                               | `nx run-many -t build`                                                                              |
| `test:unit`                           | The `unit` test project(s)                                                                          |
| `test:types`                          | Type tests (`*.test-d.ts`) of the published packages                                                |
| `pack:check`                          | What `npm pack` would ship for each published package, its exports and dependencies (after `build`) |
| `readme:check`                        | Type-checks and runs every ` ```ts ` block in the published packages' READMEs (after `build`)       |
| `version-plan`                        | `nx release plan`: writes a file under `.nx/version-plans/`                                         |

In dianemo, `check` also type-checks `test/` (`tsconfig.json`) and `type-tests/`, which nothing else
compiles. `test:unit` is the whole Vitest suite (`test/**/*.test.ts`), and `test` is an alias for
it. `readme:check` needs `REDIS_URL`, `REQUEST_HANDLER_KEY` (32+ characters) and `ACME_API_TOKEN`
(anything), which the examples read as a consumer's code would. Also:

| Script                        | Runs                                                       |
| ----------------------------- | ---------------------------------------------------------- |
| `bench` / `bench:list`        | The benchmark scenarios in `bench/` (`docs/benchmarks.md`) |
| `release` / `release:publish` | The by-hand release fallback (CONTRIBUTING.md#publishing)  |
| `version-plan:check`          | Whether the branch's plans cover what it touched           |

The scripts in `scripts/` are TypeScript run directly by Node (`node scripts/<name>.ts`): no
`tsx`, no build. The shared ones (`sort-imports.ts`, `check-licenses.ts`, `check-pack.ts`,
`check-readme-examples.ts`, `release-versions.ts`) are identical copies of the standards
repository's `shared/scripts/`; a change goes there first (standards 4.7). Sort specific files with
`node scripts/sort-imports.ts <path>...`.

## Nx Targets

Run with `npx nx run <project>:<target>`, or across projects with `npx nx run-many -t <target>`.

| Project                  | Targets                   |
| ------------------------ | ------------------------- |
| `@dianemo/core`          | `build`, `check`, `clean` |
| `@dianemo/backend-redis` | `build`, `check`, `clean` |

The backend's `build` and `check` depend on core's `build` (`^build`). The tests run from the root
`vitest.config.ts`, not as Nx targets.

## Before Creating a PR

CI runs each of these as its own step and fails on any (standards 8):

```sh
npm run format:check && npm run sort-imports:check && npm run lint && npm run check \
  && npm run license:check && npm run build && npm run test:unit && npm run test:types \
  && npm run pack:check && npm run readme:check
```

In dianemo, run the tests and the README check with Redis, or half of what CI runs never happens
locally (see Running Tests). CI's `test` job runs the suite against Redis, once with the lockfile's
`ioredis` and once with the lowest version the peer range admits. `test-no-redis` runs it with no
Redis at all, and `packaging` installs core's tarball into a bare project to prove it works without
`ioredis`.

`npm run format` and `npm run sort-imports` fix what their checks report. Run the focused tests for
what you changed; CI runs the full suite.

A change to a released package needs a version plan: `npm run version-plan`, then commit the file in
`.nx/version-plans/`. A breaking change is `major`, also before 1.0. The PR description comes from
the `pr-description` skill.

Each published package needs one: `@dianemo/core` and `@dianemo/backend-redis`, for any change
outside Markdown. A renamed error `code` or a moved Redis key layout is breaking.

## Running Tests

- Unit tests need no `.env`, database, Redis or server.
- While working, run the focused tests (one file, or a tag expression); the full suite runs in CI,
  or once at the end.
- Details: the `test` skill.

```sh
docker run -d --rm -p 6379:6379 redis:7-alpine                      # the image CI uses
npx vitest run test/conformance.test.ts                              # one file
REDIS_URL=redis://localhost:6379 npx vitest run --typecheck          # what CI's test job runs
```

Without `REDIS_URL` every Redis-backed case skips, and the suites that run against each backend
don't generate their Redis half at all, so about half the suite is absent from a green run. Set it
with no trailing slash: the harnesses append a database index. The full run takes about six
minutes, one file at a time.

## Troubleshooting

- `pack:check` or `readme:check` says `dist/…` is missing → `npm run build` first.
- `license:check` fails on a new dependency → pick another, or get a maintainer's approval and add
  it to `license-exceptions.json` and `NOTICE`.
- An engine warning on install → use the Node version in `.nvmrc`.
- A test passes on the memory backend and fails on Redis, or the reverse → the backends disagree.
  Fix both: `test/conformance.test.ts` is the contract.
- `npm run release:publish` refuses a valid one-time password → pass it as `NPM_CONFIG_OTP=<code>`,
  not `--otp`: Nx reads it as a number and drops a leading zero.

## DO

- Run the CI checks before pushing
- Add a version plan for every changed released package

## DON'T

- Don't publish by hand: releases go through the version-bump PR and `publish.yml`
- Don't edit a shared script in `scripts/` here; change it in the standards repository
