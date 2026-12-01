## Description

**REQUIRED** | What prompted this, what it does, and what standard it was held to, in one paragraph. The gist, not a file list. Write every paragraph and bullet in this body as one line (GitHub turns each newline into a forced break), and keep the whole body under 5,000 characters.

## Changes Made

**REQUIRED** | Three to seven themes, not one per file or per commit. Say what changed and **why this way**, naming the alternative you rejected where there was one. A change to backend semantics says that both backends changed, or why one needed no change.

## Version Plan

A change to `@dianemo/core` or `@dianemo/backend-redis` outside Markdown needs a version plan: run `npm run version-plan` and commit the file it writes in `.nx/version-plans/`. Other changes need none (CI's version-plan check says which). Name the bump each package takes.

A renamed error `code`, a moved key layout or a changed public signature is breaking, so its plan is `major`; list each break here with what a consumer must do. **A key layout change is a rolling-deploy hazard**: replicas metering different key names can't see each other's balance, so the fleet can send at up to twice the agreed rate during a rollout. Say so here as well as in the plan.

- [ ] Version plan included, or not needed

## Testing

**REQUIRED** | What you ran, and what you could not.

- [ ] Existing tests pass, with `REDIS_URL` set and `--typecheck`, so both backends and the type-level suite ran
- [ ] New tests added (if applicable)

Give the test totals, and any test assertion you changed with why the behaviour under it is still right. Name anything you could not exercise.

## Additional Notes

**OPTIONAL** | Anything else a reviewer needs that the diff can't tell them: a drive-by fix, a related-looking thing you left alone and why, a known limitation, a reverted approach, a house rule this PR changes.
