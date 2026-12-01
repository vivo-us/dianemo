# Contributing

## Setup

```sh
fnm use   # or nvm use: Node 26, from .nvmrc
npm ci
docker run -d --rm -p 6379:6379 redis:7-alpine   # for the Redis-backed tests
```

The packages support Node 22 and later (`engines.node`), so library code uses no API newer than
Node 22. Development and CI use the version in `.nvmrc`.

## Making a change

1. Branch from `master` as `feature/`, `bugfix/`, `hotfix/` or `chore/` plus a lowercase,
   hyphenated description, optionally led by the issue number (`feature/42-websocket-rooms`).
   `chore/` covers docs, refactoring, tests, CI and dependencies. Title the PR as a Conventional
   Commits header, e.g. `feat: several rate limits per client`; `labels.yml` fails a PR whose
   branch name or title breaks these rules.
2. Make the change with tests in `test/`, named for the behaviour they pin:
   `it("sizes from a stored refresh token when the response omits one")`.
3. A change to what a backend operation means is a change to **both** backends.
   `test/conformance.test.ts` runs one suite against each and is the guard, but only with Redis
   (see below).
4. If it changes a published package, add a version plan (see [Version plans](#version-plans)).
5. Run the checks CI runs:

   ```sh
   npm run format:check && npm run sort-imports:check && npm run lint && npm run check \
     && npm run license:check && npm run build \
     && REDIS_URL=redis://localhost:6379 npx vitest run --typecheck \
     && npm run pack:check && npm run readme:check
   ```

   Run the last two lines with `REDIS_URL=redis://localhost:6379`. `readme:check` also needs
   `REQUEST_HANDLER_KEY` (32 characters or more) and `ACME_API_TOKEN` (anything), which the
   examples read as a consumer's code would.

   `npm run format` and `npm run sort-imports` fix what their checks report.

6. Open a pull request using the template. It is squash-merged, titled and described as the PR is,
   once CI passes and a code owner approves.

### Two things a green `npm test` doesn't prove

- **Without `REDIS_URL`, about half the suite never runs.** The Redis-only files skip, and the
  suites that run against every backend, `test/conformance.test.ts` first among them, don't
  generate their Redis half at all, so the skip count understates it. A backend change verified
  without Redis isn't verified. Set `REDIS_URL` with no trailing slash: the harnesses append a
  database index.
- **`npm test` omits `--typecheck`**, so `test/typeInference.test-d.ts`, which guards plugin
  inference, doesn't run. `npm run test:types` runs it alone.

The full run with Redis takes about six minutes. `fileParallelism` is off on purpose: several
suites assert on timing and on occupancy at a shared upstream.

### Tests read source, not the build

`vitest.config.ts` aliases `@dianemo/core`, `@dianemo/core/backend` and `@dianemo/backend-redis`
to their `src/` entries, matching the `paths` the root `tsconfig.json` gives tsc, so a new subpath
export needs an entry in both. The Redis backend imports runtime values from
`@dianemo/core/backend`. Without the alias they would resolve to `packages/core/dist`. A fresh
clone hasn't built that, and a stale one makes the Redis half of a run read old core while the
memory half reads your edits.

`npm run build` is still required before `pack:check`, `readme:check` and publishing.

## Comments

Comments follow the [`comments`](.claude/skills/comments/SKILL.md) skill, including its dianemo
section: a comment carries a fact that isn't in the code, the types, the test names or `docs/`.

## Version plans

A change to `@dianemo/core` or `@dianemo/backend-redis` outside Markdown needs a plan:

```sh
npm run version-plan          # writes .nx/version-plans/<name>.md
npm run version-plan:check
```

The plan body becomes the package's `CHANGELOG.md` entry, so write it as a release note. A breaking
change is `major`. That includes a renamed error `code`, which hosts match on, and a moved Redis key
layout, which is also a rolling-deploy hazard the plan must spell out.

## Publishing

Two workflows release for you. `create-version-pr.yml` runs on every push to master. While a
version plan is pending it runs `npm run release`, which applies the plans, bumps the versions,
writes each package's `CHANGELOG.md` and deletes the plans. It then opens one PR from
`chore/release-next`, and rebuilds that branch each time master gains another plan. Don't push to
it by hand. The `Version Plan Check` workflow skips the `chore/release-` prefix, because a release
consumes the plans the check looks for. Never name another branch `chore/release-…`.

Merging that PR is the release. `publish.yml` runs on every push to master, but publishes only when
the push merged a PR from a `chore/release-` branch of this repository. It publishes each version
master names that npm doesn't have, with provenance, and tags the commit `<package>@<version>`. A
version bumped in any other PR is not published. It authenticates through npm trusted publishing,
so there is no token and no one-time password. To retry a release that failed part-way, run it from
the Actions tab: it skips what already went out.

The release workflow does two things `npm run release` doesn't. It syncs the lockfile with
`npm install --package-lock-only`, since `nx.json` skips that. It also runs
`scripts/join-changelog-entries.mjs`, because Nx appends the PR link to the first line of a plan's
body, which for a plan wrapped at 80 columns is the middle of its opening sentence.

**By hand**, should `create-version-pr.yml` be unavailable: make the same PR from a branch named
`chore/release-<version>`, running those three commands yourself. Merging it publishes like any
other release PR. Should `publish.yml` be unavailable too, tag the merge commit
`<package>@<version>` for each package and publish from it with
`NPM_CONFIG_OTP=<code> npm run release:publish`. The one-time password has to arrive by
environment. Nx parses `--otp` with yargs, which reads it as a number and drops a leading zero, so
about one code in ten reaches npm a digit short and is refused. Quoting doesn't help.

## License

By submitting a contribution you agree that it is licensed under the Apache License 2.0, as
section 5 of the license provides.
