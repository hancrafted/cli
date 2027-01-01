import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

const repository = resolve(import.meta.dirname, '..');
const oxlint = join(repository, 'node_modules/oxlint/bin/oxlint');
const plugin = join(repository, 'scripts/oxlint-no-verdict-assertion.ts');
const scratch = mkdtempSync(join(tmpdir(), 'verdict-rule-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

function lint(source: string): string {
  const config = join(scratch, 'oxlintrc.json');
  const file = join(scratch, 'probe.ts');
  writeFileSync(
    config,
    JSON.stringify({ jsPlugins: [plugin], rules: { 'hancrafted-verdict/no-verdict-assertion': 'error' } }),
  );
  writeFileSync(file, source);
  const run = spawnSync(process.execPath, [oxlint, '-c', config, file], { encoding: 'utf8' });
  return run.stdout + run.stderr;
}

describe('success cases', () => {
  it('passes a Verdict built by a function', () => {
    // ARRANGE
    const source =
      'type Verdict = { pass: boolean };\nexport const made = verdict(true);\ndeclare function verdict(p: boolean): Verdict;\n';

    // ACT
    const output = lint(source);

    // ASSERT
    expect(output).not.toContain('no-verdict-assertion');
  });
});

describe('failure cases', () => {
  it('refuses an as Verdict assertion', () => {
    // ARRANGE
    const source = 'type Verdict = { pass: boolean };\nexport const made = { pass: true } as Verdict;\n';

    // ACT
    const output = lint(source);

    // ASSERT
    expect(output).toContain('no-verdict-assertion');
  });
});

describe('edge cases', () => {
  it('lets an assertion to another type pass', () => {
    // ARRANGE
    const source = 'type Other = { pass: boolean };\nexport const made = { pass: true } as Other;\n';

    // ACT
    const output = lint(source);

    // ASSERT
    expect(output).not.toContain('no-verdict-assertion');
  });
});
