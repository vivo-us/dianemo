---
name: test
description: Testing patterns for dianemo — the Vitest suite (runtime and type tests), where each test goes, running it against both backends with Redis, and published-package checks. Use when writing tests, deciding where a test goes, running the suite, or debugging test failures.
paths:
  - test/**
  - type-tests/**
  - vitest.config.ts
---

# Testing Patterns

Tests use **Vitest**. `src/tests/` mirrors `src/` in each package, so a source path tells you which
test covers it and a test's path tells you what it covers (standards 5.11, 4.6).

<!-- project: dianemo's layout departs from that. The suite predates the standards and lives in the
root `test/` folder, shared by both packages, because its most important files run one suite
against every backend. Moving it under each package's `src/tests/` would split those in two. -->

In dianemo, every test is in the root `test/` folder, with type tests in `test/*.test-d.ts` and
`type-tests/`. Both packages are tested from there, and many files run against each backend.

## Projects

| Project | Files               | Needs                                                                      |
| ------- | ------------------- | -------------------------------------------------------------------------- |
| `unit`  | `test/**/*.test.ts` | Nothing for the memory backend; `REDIS_URL` for the Redis half (see below) |
| `types` | `*.test-d.ts`       | (published packages) Vitest's typecheck; nothing runs                      |

`type-tests/` is compiled by `npm run check` only; Vitest's typecheck covers `test/*.test-d.ts`.

## Where Does My Test Go?

Name a file for the behaviour or the module it pins, not for a bug or a ticket.

| Changing                                 | Test                                                                              |
| ---------------------------------------- | --------------------------------------------------------------------------------- |
| what a backend operation means           | `test/conformance.test.ts`, which runs against every backend                      |
| a backend operation only one backend has | `test/redisOps.test.ts`, `test/memoryAtomicity.test.ts` and the like              |
| a client type's behaviour                | `test/clientTypes/<area>.test.ts`                                                 |
| a handler flow end to end                | `test/handler.integration.test.ts`; `start()`/`stop()` in `lifecycle.integration` |
| a Lua script                             | `test/luaScripts.test.ts`, `test/luaGuards.test.ts`                               |
| a public type or plugin inference        | `test/typeInference.test-d.ts`, or a file in `type-tests/`                        |

## Running Tests

```sh
docker run -d --rm -p 6379:6379 redis:7-alpine                  # the image CI uses
npm run test:unit                                                # memory backend only
npm run test:types                                               # type tests
npx vitest run test/conformance.test.ts                          # one file
REDIS_URL=redis://localhost:6379 npx vitest run --typecheck      # everything, as CI's test job
```

During work, run the focused tests (the file, or a tag expression); CI runs the full suite.

**Without `REDIS_URL`, about half the suite never runs.** Redis-only files skip, and the suites that
run against every backend don't generate their Redis half, so the skip count understates the gap.
A backend change verified without Redis is not verified. Set `REDIS_URL` with no trailing slash: the
harnesses append a database index.

The full run takes about six minutes. `fileParallelism` is off: several suites assert on timing and
on occupancy at a shared upstream, and parallel files made them measure the machine.

Tests read source, not `dist`: `vitest.config.ts` aliases each package to its `src/` entry, so a
fresh clone runs the tests before any build.

## Published Packages

For each package published to npm (standards 4.6):

- **Type tests** (`src/tests/*.test-d.ts`, the `types` project) pin the public types with
  `expectTypeOf`, so a change that widens one to `any` fails.
- **README examples** are code: `npm run readme:check` type-checks every ` ```ts ` block against
  the built package and runs it.
- **Package contents**: `npm run pack:check` checks what `npm pack` would ship (no tests), the
  `exports` map, and that declared dependencies match what the build imports.

In dianemo, `readme:check` needs `REDIS_URL`, `REQUEST_HANDLER_KEY` (32+ characters) and
`ACME_API_TOKEN`: the quick starts connect to Redis and call a stub server they start themselves. CI's `packaging` job also installs core's tarball into a bare project
and asserts `ioredis` didn't come with it.

## Writing Tests

- Test through the public API (a library's `src/index.ts`, a service's HTTP routes), not private
  helpers, unless a helper has rules of its own worth pinning down.
- Table-driven cases with `it.each`; one case per behaviour.
- Assert the error class and its fields (or the error code), not only that something threw.
- No snapshots for values a reader can't check by eye.
- Name a test for the behaviour: `it("returns 404 for a project in another organization")`.

## DO

- Add type tests and README examples with every new public API of a published package
- Put a change to backend semantics in `test/conformance.test.ts`, and run it with Redis
- Write a test named for the behaviour instead of a comment that narrates a bug

## DON'T

- Don't name a file after a bug or ticket, or invent an aspect
- Don't forget `.js` on relative imports in Node packages; sort imports like source files
- Don't point `REDIS_URL` at a Redis holding data you care about: the suites flush their database
