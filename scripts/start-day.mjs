import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export function vietnamDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Saigon",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const value = (kind) => parts.find((p) => p.type === kind).value;
  return `${value("year")}-${value("month")}-${value("day")}`;
}

export function startDay({
  cwd = process.cwd(),
  date = vietnamDate(),
  base,
  fetch = true,
  check = false,
} = {}) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    Number.isNaN(Date.parse(`${date}T00:00:00Z`)) ||
    new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date
  )
    throw new Error("INVALID_DATE");
  const git = (...args) => {
    try {
      return execFileSync("git", args, {
        cwd,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      }).trim();
    } catch {
      throw new Error("GIT_COMMAND_FAILED");
    }
  };
  const succeeds = (...args) => {
    try {
      git(...args);
      return true;
    } catch {
      return false;
    }
  };
  let current;
  try {
    current = git("symbolic-ref", "--short", "HEAD");
  } catch {
    throw new Error("DETACHED_HEAD");
  }
  for (const state of [
    "MERGE_HEAD",
    "CHERRY_PICK_HEAD",
    "REVERT_HEAD",
    "rebase-merge",
    "rebase-apply",
  ]) {
    if (fs.existsSync(path.resolve(cwd, git("rev-parse", "--git-path", state))))
      throw new Error("GIT_OPERATION_IN_PROGRESS");
  }
  const target = `work/${date}`;
  if (current === target) return target;
  if (check)
    throw new Error(
      `WRONG_DAILY_BRANCH: run node scripts/start-day.mjs before editing`,
    );
  if (git("status", "--porcelain"))
    throw new Error(
      "WORKTREE_DIRTY: commit or resolve existing work before switching days",
    );
  if (fetch) {
    try {
      git("fetch", "origin");
    } catch {
      throw new Error("FETCH_FAILED: check remote access; branch unchanged");
    }
  }
  if (!base) {
    try {
      base = git("symbolic-ref", "--short", "refs/remotes/origin/HEAD").replace(
        /^origin\//,
        "",
      );
    } catch {
      if (!fetch)
        throw new Error("BASE_NOT_FOUND: configure origin/HEAD or pass --base");
      const remote = git("ls-remote", "--symref", "origin", "HEAD");
      base = remote.match(/^ref: refs\/heads\/(.+)\s+HEAD$/m)?.[1];
    }
  }
  if (
    !base ||
    !succeeds("check-ref-format", `refs/heads/${base}`) ||
    !succeeds("rev-parse", "--verify", `refs/remotes/origin/${base}^{commit}`)
  )
    throw new Error("BASE_NOT_FOUND");
  const source = `refs/remotes/origin/${base}`;
  // Deliberately conservative after squash merges: require explicit resolution
  // rather than guessing that yesterday's commits were integrated elsewhere.
  if (!succeeds("merge-base", "--is-ancestor", "HEAD", source))
    throw new Error(
      "PREVIOUS_BRANCH_UNMERGED: integrate previous commits before starting another day",
    );
  if (succeeds("show-ref", "--verify", `refs/heads/${target}`))
    git("switch", target);
  else git("switch", "--no-track", "-c", target, source);
  return target;
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    const args = process.argv.slice(2);
    let base;
    let check = false;
    for (let i = 0; i < args.length; i++) {
      if (args[i] === "--check") check = true;
      else if (args[i] === "--base" && args[i + 1]) base = args[++i];
      else
        throw new Error(
          "USAGE: node scripts/start-day.mjs [--base branch] [--check]",
        );
    }
    console.log(`Daily branch: ${startDay({ base, check })}`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
