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

Push changes on a work branch and open a pull request into `main`. Merge once the required check and any configured reviews pass. GitHub runs the pipeline again on the resulting `main` commit.

[GitHub branch ruleset controls](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets)
