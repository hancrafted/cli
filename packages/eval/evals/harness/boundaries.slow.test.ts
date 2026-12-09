import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const repoRoot = path.resolve(import.meta.dirname, '../..');
const scratch = mkdtempSync(path.join(tmpdir(), 'boundaries-test-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

// Spelled apart so the legacy runner-swap scan does not read the probe as a real import.
const PACKAGE = 'promptfoo';

type Files = Record<string, string>;

/** A tiny copy of the evals layout, cruised with the repo's own dependency-cruiser config. */
function cruise(files: Files): { status: number | null; output: string } {
  const root = mkdtempSync(path.join(scratch, 'tree-'));
  const layout: Files = {
    'tsconfig.json':
      '{"compilerOptions":{"allowImportingTsExtensions":true,"module":"ESNext","moduleResolution":"Bundler"}}',
    'evals/harness/ports.ts': 'export type Port = string;\n',
    'evals/harness/adapters/claude.ts': "import type { Port } from '../ports.ts';\nexport const a: Port = '';\n",
    'evals/skills/a/grader.ts': "import type { Port } from '../../harness/ports.ts';\nexport const g: Port = '';\n",
    'evals/skills/b/grader.ts': 'export const g = 1;\n',
    // Stand-in packages, inside the tree so the repo's own path does not decide what is excluded.
    'node_modules/promptfoo/package.json': '{"name":"promptfoo","main":"index.js"}',
    'node_modules/promptfoo/index.js': 'module.exports = {};\n',
    ...files,
  };
  for (const [name, content] of Object.entries(layout)) {
    mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    writeFileSync(path.join(root, name), content);
  }
  const run = spawnSync(
    path.join(repoRoot, 'node_modules/.bin/depcruise'),
    ['--config', path.join(repoRoot, '.dependency-cruiser.cjs'), 'evals'],
    { cwd: root, encoding: 'utf8' },
  );
  return { status: run.status, output: run.stdout + run.stderr };
}

describe('evals boundaries', () => {
  it('accepts skills importing the harness and adapters importing the core', () => {
    const { status, output } = cruise({});

    expect(status, output).toBe(0);
  });

  it.each([
    ['evals-harness-imports-no-skill', { 'evals/harness/probe.ts': "import '../skills/a/grader.ts';\n" }],
    ['evals-harness-imports-no-skill', { 'evals/harness/adapters/probe.ts': "import '../../skills/a/grader.ts';\n" }],
    ['evals-harness-core-imports-no-adapter', { 'evals/harness/probe.ts': "import './adapters/claude.ts';\n" }],
    [
      'evals-harness-core-imports-no-adapter',
      {
        'evals/harness/probe.ts': "import './promptfoo/provider.ts';\n",
        'evals/harness/promptfoo/provider.ts': 'export {};\n',
      },
    ],
    ['evals-harness-core-imports-no-adapter', { 'evals/harness/probe.ts': `import '${PACKAGE}';\n` }],
    [
      'evals-harness-core-imports-no-adapter',
      {
        'evals/harness/probe.ts': "import './phoenix/export.ts';\n",
        'evals/harness/phoenix/export.ts': 'export {};\n',
      },
    ],
    ['evals-harness-core-imports-no-adapter', { 'evals/harness/report/probe.ts': "import '../adapters/claude.ts';\n" }],
    ['evals-harness-core-imports-no-adapter', { 'evals/harness/report/probe.ts': `import '${PACKAGE}';\n` }],
    ['evals-no-cross-skill', { 'evals/skills/a/probe.ts': "import '../b/grader.ts';\n" }],
  ] as [string, Files][])('fails naming %s when a probe import breaks it', (rule, probe) => {
    const { status, output } = cruise(probe);

    expect(status, output).not.toBe(0);
    expect(output).toContain(rule);
  });
});
