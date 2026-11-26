import { spawn } from "node:child_process";

// Stream the patch directly to Gitleaks. Never print it or write a report
// containing credentials; Gitleaks redacts any finding before emitting output.
const scanner = spawn(
  "docker",
  [
    "run",
    "--rm",
    "-i",
    "ghcr.io/gitleaks/gitleaks:v8.30.1@sha256:c00b6bd0aeb3071cbcb79009cb16a60dd9e0a7c60e2be9ab65d25e6bc8abbb7f",
    "stdin",
    "--redact=100",
    "--no-banner",
  ],
  { stdio: ["pipe", "inherit", "inherit"], windowsHide: true },
);
const git = spawn("git", ["diff", "--cached", "--binary", "--no-ext-diff"], {
  stdio: ["ignore", "pipe", "pipe"],
  windowsHide: true,
});
git.stdout.pipe(scanner.stdin);
scanner.stdin.on("error", () => {});
const gitExit = new Promise((resolve) => {
  git.on("error", () => {
    console.error("Could not inspect staged changes.");
    scanner.kill();
    resolve(1);
  });
  git.on("close", (code) => {
    if (code !== 0) scanner.kill();
    resolve(code ?? 1);
  });
});
const scannerExit = new Promise((resolve) => {
  scanner.on("error", () => {
    console.error("Secret scan unavailable: Docker must be running.");
    git.kill();
    resolve(1);
  });
  scanner.on("close", (code) => {
    if (code !== 0) git.kill();
    resolve(code ?? 1);
  });
});
const results = await Promise.all([gitExit, scannerExit]);
process.exitCode = results.every((code) => code === 0) ? 0 : 1;
