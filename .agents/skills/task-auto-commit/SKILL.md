---
name: task-auto-commit
description: Automatically create a local Git commit after completing and verifying a code, documentation, or configuration task. Review task-owned changes for sensitive data before committing. Do not use for unfinished work, plans awaiting approval, or question-only responses. Never auto-push.
---

# Commit completed tasks automatically

The user has authorized automatic local commits after completing tasks in this repository. Do not request routine commit permission again. This authorization does not include pushing, publishing, deploying, rewriting history, or changing Git configuration. Follow any later instruction such as "do not commit yet."

## Completion gate

- Complete the approved scope, apply `verification-review`, pass required checks, and update relevant documentation/results before committing. Report unavailable optional checks accurately; never claim they passed.
- Do not commit unapproved implementation, failed or unfinished tasks, or use a commit as evidence of completion. Do not create empty commits when the task has no changes.
- Do not collect changes from older tasks or create a task plan merely to commit a small edit.

## Daily branch and local secret scan

- Before editing task files, run `node scripts/start-day.mjs`. It selects `work/YYYY-MM-DD` in Asia/Saigon and refuses unsafe cross-day switches. Never commit directly to the integration branch.
- Before staging/committing, run `node scripts/start-day.mjs --check`. If the date changed or the branch is wrong, stop the commit step and resolve the previous work explicitly; never move it with reset or an automatic stash.
- After staging only reviewed task changes, run `node scripts/scan-staged-secrets.mjs`. Docker must be available; this runs pinned Gitleaks with redacted output. A failed or unavailable scan blocks the commit. It supplements, rather than replaces, the sensitive-data review below.
- A successful local check does not mean GitHub CI or merge protection has passed. Do not auto-push, open a PR, or merge merely because a local commit succeeds.

## Identify task-owned changes

1. Inspect `git status --short`, working diffs, and staged diffs. Use the initial working-tree state and actual edits to identify task-owned files/hunks; dirty files are not automatically yours.
2. Review the intended content, including full contents of newly added files and generated documentation. Apply the sensitive-data gate below before staging and again against the exact proposed commit.
3. Stage explicit paths only. Never use `git add .`, `git add -A`, or `git commit -a`. Separate task-owned hunks from unrelated changes in the same file. If ownership cannot be established safely, stop only the commit step and report the specific ambiguity without modifying unrelated work.
4. Check staged filenames, content, and `git diff --cached --check`. Do not unstage, reset, stash, edit, or delete the user's changes to make the index clean.

## Sensitive-data gate

Never commit sensitive data, even when it appears in a task-owned or already tracked file. A filename, `.gitignore` rule, or passing scanner is not proof that content is safe.

- Exclude real API keys, passwords, tokens, cookies, session credentials, authorization headers, private keys, encryption/master keys, credential-bearing URLs, and connection strings containing secrets.
- Exclude real `.env` files, credential stores, database dumps/backups, private user/customer documents, personal data, production exports, and local logs/temp files. Review screenshots, test fixtures, generated reports, and HTML/JSON documentation for embedded sensitive content as well.
- Commit example configuration or fixtures only when their contents are verified placeholders, synthetic data, or public material approved for the repository. A name such as `.env.example` does not make real values safe.
- Inspect the exact staged content and any working content that `git commit --only` would include. Use an existing repository secret scanner when available; do not install a new dependency or claim scanning occurred without running it. Content review remains necessary, including when a scanner passes.
- If sensitive content is found, do not print the value, copy it into a commit message/report, or bypass a hook. Identify only its path and category. Exclude that content from the commit; if you staged it in this task, remove only your staged addition while preserving the working file and any pre-existing user staging. Do not silently redact or delete the user's local data.
- Commit the remaining changes only when they still form a complete, verified task. Otherwise report that the commit is blocked until the sensitive content can be separated or replaced appropriately. Do not treat routine auto-commit authorization as permission to include sensitive content.
- If a secret is already in history, report its location without exposing the value. Do not rewrite history, rotate credentials, or claim the leak is fixed without explicit authorization for those actions.

## Create and verify the commit

- Create one commit for the completed task with a concise message in the user's language describing the concrete change; include an existing task slug when useful. Do not invent task IDs or claim unfinished work.
- When the index contains only task-owned changes, commit normally. If unrelated changes are already staged and each selected task file is entirely task-owned, use `git commit --only -- <task-files>` after staging new files and reviewing the selected working diffs. Do not use `--only` for files containing unrelated or unreviewed hunks because it takes their working-tree contents. If safe separation is not possible, report the commit blocker instead of including unrelated work.
- For multiline messages, use a temporary UTF-8 file with `git commit -F <file>`. Never include sensitive data in commit messages.
- Respect configured hooks and signing. Never use `--no-verify`, disable signing, amend/reset/rebase/force, or change user.name/email to bypass failure. Diagnose a failed commit and fix only in-scope issues; ask only when information or authorization is actually missing.
- After committing, inspect `git log -1 --oneline`, `git show --stat --oneline HEAD`, and `git status --short`. Confirm the commit contains the intended files/hunks; do not report a clean working tree when unrelated changes remain.
- Report the short commit hash and verification results in the completion response. If committing failed, state the exact blocker and what was verified; never claim a commit exists when it does not. Never auto-push.
