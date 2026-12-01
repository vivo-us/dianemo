---
name: pr-description
description: Generate a PR description from the repo's pull request template, check the PR title, and apply both to the current branch's GitHub PR
disable-model-invocation: true
argument-hint: "[additional context]"
---

# Generate PR Description

## PR Template

!`cat "$(git rev-parse --show-toplevel)/.github/pull_request_template.md" 2>/dev/null || echo "NO_TEMPLATE — no .github/pull_request_template.md found; use a sensible default structure (Description / Changes Made / Version Plan / Testing / Additional Notes)."`

## Branch Context

- **Current branch:** !`git branch --show-current`
- **Existing PR for this branch:** !`gh pr view --json number,title,url,baseRefName 2>/dev/null || echo "NONE"`
- **Commits on this branch:**

!`git log --oneline master...HEAD`

- **Diff stats:**

!`git diff --stat master...HEAD`

- **Version plans on this branch:**

!`git diff --name-only master...HEAD -- .nx/version-plans/ 2>/dev/null || true`

## Instructions

This skill checks and updates the GitHub PR **only** — it must NOT write any file in the repo
(e.g. `pr-description.md`).

1. Analyze the commits and diff stats above to understand what changed. If the PR's base is not
   `master` (a stacked PR), diff against its base instead.
2. Read the key changed files to understand the changes in detail (focus on non-generated files;
   skip lockfiles, bundled OpenAPI output and generated clients).
3. Fill in the sections of the PR template above:
   - **Description**: what prompted the change and what it does, in 1–3 sentences. No file lists.
   - **Changes Made**: bullets grouped by package or area (`**@dianemo/core:** Added the archive
endpoint`), one line per change, saying what changed and, where the diff can't show it, why.
     Group by the change, not by file: a fix applied in two places is one bullet.
   - **Version Plan**: check the box when a file under `.nx/version-plans/` is listed above, or
     when the diff touches no package the template lists as needing one. Name the bump each
     released package takes. A breaking change is a `major` plan, even before 1.0.
   - **Testing**: which tests were added or changed, which packages are affected, what you ran.
   - **Additional Notes**: migrations, new env vars, new permissions, roles, event types or
     provisioning keys, breaking changes for consumers (SDK users, app services, UI routes), and
     deployment considerations.
   - A section the template marks **REQUIRED** is always filled in. An **OPTIONAL** section with
     nothing to say is removed, heading included, never left as "N/A". Keep **Version Plan** and
     its checkbox. Delete the template's guidance text (the `**REQUIRED** | …` lines) too.
4. Check the PR's title. It becomes the squashed commit on `master`, so it must be a Conventional
   Commits header: `<type>[(<scope>)][!]: <summary>`, where `<type>` is `feat`, `fix`, `perf`,
   `refactor`, `docs`, `test`, `build`, `ci`, `chore` or `revert`, `<scope>` is the package or
   area, and `!` marks a breaking change. The summary is imperative, starts lowercase unless it
   begins with a name, has no trailing period, and the whole title is at most 72 characters. If the
   current title doesn't fit or no longer describes the change, set a new one with
   `gh pr edit <number> --title "…"` in step 5.
5. Update the PR on GitHub with the completed description:
   - If **Existing PR for this branch** above is `NONE`, stop and tell the user there is no PR to
     update (offer to run `gh pr create --base master` if they want one). Do NOT create a local file.
   - Otherwise, write the body to a temp file in the session scratchpad (never in the repo), check
     its length with `wc -m`, run `gh pr edit <number> --body-file <scratchpad>/pr-body.md`, then
     report the PR URL.

## Guidelines

- **Under 5,000 characters**, footer included. Terse bullets, one line per change, no per-test or
  rationale prose. Over the limit, cut in this order: detail the diff already shows, the journey
  (intermediate approaches, review rounds), evidence that belongs in a PR comment. Never cut breaking
  changes, upgrade steps or migration notes.
- **Never hard-wrap.** GitHub renders a PR body with every newline as a line break, so write each
  paragraph and each bullet as one line; only blank lines between blocks and the newline before a
  bullet are real.
- Be specific about what changed — not vague.
- Mention new dependencies, environment variables and permissions, and whether migrations are needed.
- If commits reference issue numbers, include them (`Closes #123`).
- The PR reflects only **pushed** commits. If `git status` shows uncommitted changes or the branch is
  ahead of its remote, warn the user that those changes won't be in the PR until pushed.
- Only check a template checkbox ("Version Plan", "tests pass") if you have actually verified it.
  Leave unverifiable boxes unchecked and say why, rather than checking them optimistically.

$ARGUMENTS
