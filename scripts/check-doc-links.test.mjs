import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const checker = fileURLToPath(new URL('./check-doc-links.mjs', import.meta.url));

function fixture(t, content) {
  const cwd = mkdtempSync(join(tmpdir(), 'openmole-docs-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd, stdio: 'ignore' });
  git('init', '--quiet');
  mkdirSync(join(cwd, 'docs'));
  writeFileSync(join(cwd, 'README.md'), content);
  writeFileSync(join(cwd, 'docs', 'A # guide.md'), '# Getting Started\n');
  writeFileSync(join(cwd, 'untracked.md'), '[Ignored](missing.md)\n');
  git('add', 'README.md', 'docs');
  return spawnSync(process.execPath, [checker], { cwd, encoding: 'utf8' });
}

test('checks encoded paths and anchors without fetching URLs or reading fenced links', (t) => {
  const result = fixture(t, [
    '[Guide](docs/A%20%23%20guide.md#getting-started)',
    '[Alt][guide]',
    '[guide]: <docs/A %23 guide.md>',
    '[Offline](https://example.invalid/missing)',
    '````md',
    '```',
    '[Ignored](missing.md)',
    '```',
    '````',
    '~~~md',
    '[Ignored](missing.md)',
    '~~~',
  ].join('\n'));
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /2 tracked files/);
});

test('reports a missing path, a missing anchor, and a reference definition with lines', (t) => {
  const result = fixture(t, [
    '[Missing](docs/no.md)',
    '[No heading](docs/A%20%23%20guide.md#missing)',
    '[missing]: missing.md',
  ].join('\n'));
  assert.equal(result.status, 1);
  assert.match(result.stderr, /README\.md:1: missing local link target/);
  assert.match(result.stderr, /README\.md:2: missing Markdown anchor/);
  assert.match(result.stderr, /README\.md:3: missing local link target/);
});
