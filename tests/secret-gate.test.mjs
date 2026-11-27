import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const gate = fileURLToPath(new URL('../scripts/scan-staged-secrets.mjs', import.meta.url));

test('the staged secret gate passes clean changes and blocks a staged synthetic token', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'video-studio-secret-gate-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const run = (command, args) => spawnSync(command, args, { cwd, encoding: 'utf8', timeout: 120_000 });
  const git = (...args) => {
    const result = run('git', args);
    assert.equal(result.status, 0, result.stderr);
  };
  const scan = () => run(process.execPath, [gate]);

  git('init', '-q');
  writeFileSync(join(cwd, 'notes.txt'), 'Render a local preview.\n');
  git('add', '--', 'notes.txt');
  const clean = scan();
  assert.equal(clean.status, 0, clean.stderr);

  // Build the synthetic value only inside the temporary repository.
  const fixture = ['ghp', 'aB3dE5gH7jK9mN2pQ4sT6vW8xY0zC1fG3hJ5'].join('_');
  writeFileSync(join(cwd, 'settings.env'), `GITHUB_TOKEN=${fixture}\n`);
  assert.equal(scan().status, 0, 'Unstaged files should not affect the staged gate');
  git('add', '--', 'settings.env');
  const blocked = scan();
  const output = blocked.stdout + blocked.stderr;
  assert.equal(output.includes(fixture), false, 'The scanner must redact the fixture');
  assert.equal(blocked.status, 1);
  assert.match(output, /leaks found:\s*[1-9]/i);
});
