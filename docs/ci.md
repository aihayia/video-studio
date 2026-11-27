# CI and merging to main

GitHub Actions runs [CI](../.github/workflows/ci.yml) on branch pushes, pull requests targeting `main`, merge-queue commits, and pushes to `main`. The workflow can also be started manually. A feature branch push gives early feedback. The pull request run checks the proposed merge, and the run on `main` checks what landed.

**CI required** passes when every job succeeds.

- **React build and browser integration** installs locked npm dependencies, builds React, and runs Chrome against generated pilot media. It verifies a real MP4 and WebVTT export, records Node-side editor server coverage, and runs npm audit.
- **Python and Manim** uses Ruff for syntax and undefined-name checks, compiles Python modules, runs the unit suite and Manim smoke render with coverage, and audits installed Python packages.
- **Gitleaks and secret gate tests** scans commits reachable from the checked-out revision and verifies that the local staged gate accepts clean changes and blocks a synthetic credential with redacted output.
- **Semgrep SAST and rule tests** checks positive and negative examples for the repository rules and fails on a source finding or scan error.
- **Trivy dependency and configuration scan** reports high and critical findings in repository files.
- **Script and workflow checks** verifies Node script syntax and lints the GitHub Actions workflow.

The editor server coverage, Python coverage, and Trivy report are retained as workflow artifacts for seven days.

## Protect main in GitHub

Once the workflow has reported its first check, create or update the active branch ruleset for `main` in **Settings → Rules → Rulesets**. Require a pull request and the **CI required** status check from GitHub Actions. Require the branch to be up to date before merging, or use a merge queue. Configure any bypasses according to the repository's access policy.

## Automatically open and merge work branch PRs

The [auto-PR workflow](../.github/workflows/auto-pr.yml) runs from the default branch when GitHub requests push CI for a same-repository `work/*` branch. It opens or reuses a PR into `main` and requests auto-merge. Draft PRs are left in draft. GitHub waits for required checks and reviews, then uses a merge commit so subsequent pushes on the same daily branch build on commits already in `main`. If `main` uses a merge queue, the queue controls the merge method.

Set up the repository once before relying on automation.

1. Enable **Allow auto-merge** and **Allow merge commits** in **Settings → General → Pull Requests** if using auto-merge without a merge queue. Turn off **Automatically delete head branches** if you reuse the same daily branch after a merge. Keep **CI required** from GitHub Actions in an active ruleset for `main`. The workflow verifies that this ruleset requires the check before requesting auto-merge.
2. Create a private GitHub App with repository **Contents** and **Pull requests** write permissions. Install it for this repository and keep it subject to the ruleset.
3. Create a GitHub Actions environment named `auto-pr`. Restrict its deployment branches to `main`. Add the App's client ID as the environment variable `AUTO_PR_APP_CLIENT_ID` and its private key as the environment secret `AUTO_PR_APP_PRIVATE_KEY`.
4. Merge the workflow into the default branch once. Push the next commit on a `work/*` branch. The App token lets GitHub run PR CI automatically. GitHub also runs CI on the resulting `main` commit.

[GitHub branch ruleset controls](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets)
