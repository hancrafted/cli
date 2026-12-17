import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { nodePorts, sourceTreeRoot, treeAssets } from '@hancrafted/host';
import type { AbsolutePath } from '@hancrafted/kernel';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Answers, CiBinary } from '../plan/plan.types.ts';
import { registry } from '../plan/registry.pure.ts';
import { GREENFIELD, SILENT, recordingPorts, runHarness } from '../testing.ts';

const assets = treeAssets(sourceTreeRoot());

const BINARY: CiBinary = { command: 'npm run -s build:bin:linux-x64', path: 'dist/hancrafted-linux-x64' };

const ALL_INTEGRATIONS = registry.map((integration) => integration.id);

const EXPECTED_WORKFLOWS = ['ci.yml', 'eval.yml', 'nightly.yml', 'security.yml'];

const UNPINNED_REFERENCE_EXCEPTIONS: readonly string[] = [];

const USES_LINE = /^\s*(?:-\s+)?uses:\s*(\S+)/;

const FORTY_HEX = /^[0-9a-f]{40}$/;

const INIT_SOURCE = join(dirname(fileURLToPath(import.meta.url)), '..');

const PIN_TABLE = 'integrations/action-pins.pure.ts';

const LITERAL_USES = /uses:\s*[^\s$]/;

const LITERAL_COMMIT_REFERENCE = /[\w.-]+\/[\w.-]+@[0-9a-f]{40}/;

let cwd: AbsolutePath;

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'harness-action-pins-guard-')) as AbsolutePath;
});

afterEach(() => {
  rmSync(cwd, { recursive: true, force: true });
});

async function renderWorkflows(ciBinary: CiBinary | undefined): Promise<Record<string, string>> {
  const answers: Answers = { integrations: ALL_INTEGRATIONS, ...(ciBinary === undefined ? {} : { ciBinary }) };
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

const sourceFiles = (folder: string): string[] =>
  readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.ts') && !file.endsWith('.test.ts'))
    .map((file) => relative(INIT_SOURCE, join(folder, file)))
    .sort();

const handWrittenReferences = (files: string[]): string[] =>
  files
    .filter((file) => file !== PIN_TABLE)
    .flatMap((file) =>
      readFileSync(join(INIT_SOURCE, file), 'utf8')
        .split('\n')
        .flatMap((line, index) =>
          LITERAL_USES.test(line) || LITERAL_COMMIT_REFERENCE.test(line) ? [`${file}:${index + 1}`] : [],
        ),
    );

describe('success cases', () => {
  it('writes no action reference by hand outside the pin table in any init source file', () => {
    // ARRANGE
    const files = sourceFiles(INIT_SOURCE);

    // ACT
    const problems = handWrittenReferences(files);

    // ASSERT
    expect(problems).toEqual([]);
  });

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
    const expectedProblems = ['x.yml: actions/checkout@v7', 'x.yml: ./local'];

    // ACT
    const problems = unpinned(workflows);

    // ASSERT
    expect(problems).toEqual(expectedProblems);
  });
});

describe('edge cases', () => {
  it('walks the four workflow-writing integration files and at least one file', () => {
    // ARRANGE
    const expectedFiles = [
      'integrations/eval-manual-workflow.pure.ts',
      'integrations/github-ci-nightly.pure.ts',
      'integrations/github-ci-steps.pure.ts',
      'integrations/trivy.pure.ts',
    ];

    // ACT
    const files = sourceFiles(INIT_SOURCE);

    // ASSERT
    expect(files.length).toBeGreaterThan(0);
    expect(files).toEqual(expect.arrayContaining(expectedFiles));
  });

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
