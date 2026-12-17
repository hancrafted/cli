import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { nodePorts, sourceTreeRoot, treeAssets } from '@hancrafted/host';
import type { AbsolutePath } from '@hancrafted/kernel';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Answers, CiBinary, IntegrationId } from '../plan/plan.types.ts';
import { GREENFIELD, SILENT, recordingPorts, runHarness } from '../testing.ts';

const assets = treeAssets(sourceTreeRoot());

const BINARY: CiBinary = { command: 'npm run -s build:bin:linux-x64', path: 'dist/hancrafted-linux-x64' };

const FULL: IntegrationId[] = [
  'archgate',
  'vitest',
  'verify',
  'mutation',
  'github-ci',
  'nightly',
  'trivy',
  'eval-manual',
];

const EXPECTED_WORKFLOWS = ['ci.yml', 'eval.yml', 'nightly.yml', 'security.yml'];

const UNPINNED_REFERENCE_EXCEPTIONS: readonly string[] = [];

const USES_LINE = /^\s*(?:-\s+)?uses:\s*(\S+)/;

const FORTY_HEX = /^[0-9a-f]{40}$/;

let cwd: AbsolutePath;

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'harness-action-pins-guard-')) as AbsolutePath;
});

afterEach(() => {
  rmSync(cwd, { recursive: true, force: true });
});

async function renderWorkflows(ciBinary: CiBinary | undefined): Promise<Record<string, string>> {
  const answers: Answers = { integrations: FULL, ...(ciBinary === undefined ? {} : { ciBinary }) };
  await runHarness(
    recordingPorts(nodePorts(assets), [], () => SILENT),
    answers,
    { cwd, facts: GREENFIELD },
  );
  const folder = join(cwd, '.github/workflows');
  return Object.fromEntries(readdirSync(folder).map((file) => [file, readFileSync(join(folder, file), 'utf8')]));
}

const references = (workflow: string): string[] =>
  workflow.split('\n').flatMap((line) => {
    const found = USES_LINE.exec(line)?.[1];
    return found === undefined ? [] : [found];
  });

const unpinned = (workflows: Record<string, string>): string[] =>
  Object.entries(workflows).flatMap(([file, text]) =>
    references(text)
      .filter((reference) => !UNPINNED_REFERENCE_EXCEPTIONS.includes(reference))
      .filter((reference) => !FORTY_HEX.test(reference.split('@')[1] ?? ''))
      .map((reference) => `${file}: ${reference}`),
  );

describe('success cases', () => {
  it.each([
    ['with a binary job', BINARY],
    ['without a binary job', undefined],
  ])('pins every uses reference by a 40-hex commit %s', async (_label, ciBinary) => {
    // ARRANGE
    const workflows = await renderWorkflows(ciBinary);

    // ACT
    const problems = unpinned(workflows);

    // ASSERT
    expect(problems).toEqual([]);
  });
});

describe('failure cases', () => {
  it('reports a tag-pinned reference', () => {
    // ARRANGE
    const workflows = { 'x.yml': '    steps:\n      - uses: actions/checkout@v7\n  uses: ./local\n' };

    // ACT
    const problems = unpinned(workflows);

    // ASSERT
    expect(problems).toEqual(['x.yml: actions/checkout@v7', 'x.yml: ./local']);
  });
});

describe('edge cases', () => {
  it.each([
    ['with a binary job', BINARY],
    ['without a binary job', undefined],
  ])('walks every expected workflow and at least one uses line %s', async (_label, ciBinary) => {
    // ARRANGE
    const workflows = await renderWorkflows(ciBinary);

    // ACT
    const files = Object.keys(workflows).sort();
    const count = Object.values(workflows).flatMap(references).length;

    // ASSERT
    expect(files).toEqual(EXPECTED_WORKFLOWS);
    expect(count).toBeGreaterThan(0);
  });
});
