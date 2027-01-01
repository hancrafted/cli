import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

const repository = resolve(import.meta.dirname, '..');
const oxlint = join(repository, 'node_modules/oxlint/bin/oxlint');
const plugin = join(repository, 'scripts/oxlint-global-alias.ts');
const scratch = mkdtempSync(join(tmpdir(), 'global-alias-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

const RULE = 'no-global-alias';

function lint(source: string): string {
  const config = join(scratch, 'oxlintrc.json');
  const file = join(scratch, 'probe.ts');
  writeFileSync(config, JSON.stringify({ jsPlugins: [plugin], rules: { [`hancrafted-globals/${RULE}`]: 'error' } }));
  writeFileSync(file, source);
  const run = spawnSync(process.execPath, [oxlint, '-c', config, file], { encoding: 'utf8' });
  return run.stdout + run.stderr;
}

describe('success cases', () => {
  it('passes a globalThis member that is not the process or the console', () => {
    // ARRANGE
    const source =
      'const g = globalThis;\nexport const found = [g.structuredClone, Reflect.get(globalThis, "fetch")];\n';
    // ACT
    const output = lint(source);
    // ASSERT
    expect(output).not.toContain(RULE);
  });
});

describe('failure cases', () => {
  it.each([
    ['an alias of globalThis', 'const g = globalThis;\nexport const found = g.process;\n'],
    ['a computed member of an alias', "const g = globalThis;\nexport const found = g['console'];\n"],
    ['an alias of an alias', 'const g = globalThis;\nconst h = g;\nexport const found = h.process;\n'],
    ['a destructured alias', 'const g = globalThis;\nconst { process: p } = g;\nexport const found = p;\n'],
    ['Reflect.get on globalThis', "export const found = Reflect.get(globalThis, 'process');\n"],
    ['Reflect.get on an alias', "const g = globalThis;\nexport const found = Reflect.get(g, 'console');\n"],
  ])('refuses the process or the console reached through %s', (_case, source) => {
    // ARRANGE
    const probe = source;
    // ACT
    const output = lint(probe);
    // ASSERT
    expect(output).toContain(RULE);
  });
});

describe('edge cases', () => {
  it('leaves a direct globalThis.process to no-restricted-properties, so one site gets one finding', () => {
    // ARRANGE
    const source = 'export const found = globalThis.process;\n';
    // ACT
    const output = lint(source);
    // ASSERT
    expect(output).not.toContain(RULE);
  });
});
