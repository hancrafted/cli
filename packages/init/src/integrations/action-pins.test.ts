import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { nodePorts, sourceTreeRoot, treeAssets } from '@hancrafted/host';
import type { AbsolutePath } from '@hancrafted/kernel';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import type { Answers, CiBinary, IntegrationId } from '../plan/plan.types.ts';
import { GREENFIELD, SILENT, recordingPorts, runHarness } from '../testing.ts';
import { ACTION_PINS } from './action-pins.pure.ts';

const assets = treeAssets(sourceTreeRoot());

const BINARY: CiBinary = { command: 'npm run -s build:bin:linux-x64', path: 'dist/hancrafted-linux-x64' };

const CORE: IntegrationId[] = ['archgate', 'vitest', 'verify', 'mutation'];

const ALLOWED_USES = Object.values(ACTION_PINS).map((pin) => `uses: ${pin.repository}@${pin.commit} # ${pin.version}`);

const USES_LINE = /^\s*(?:-\s+)?(uses:\s*\S+.*)$/;

let cwd: AbsolutePath;

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'harness-action-pins-')) as AbsolutePath;
});

afterEach(() => {
  rmSync(cwd, { recursive: true, force: true });
});

async function render(file: string, integrations: IntegrationId[]): Promise<string> {
  const answers: Answers = { integrations: [...CORE, ...integrations], ciBinary: BINARY };
  await runHarness(
    recordingPorts(nodePorts(assets), [], () => SILENT),
    answers,
    { cwd, facts: GREENFIELD },
  );
  return readFileSync(join(cwd, '.github/workflows', file), 'utf8');
}

const usesLines = (text: string): string[] =>
  text.split('\n').flatMap((line) => {
    const found = USES_LINE.exec(line)?.[1];
    return found === undefined ? [] : [found];
  });

interface Workflow {
  jobs: Record<string, { uses?: string; steps?: { uses?: string }[] }>;
}

const parsedUses = (text: string): string[] =>
  Object.values((parse(text) as Workflow).jobs).flatMap((job) => [
    ...(job.uses === undefined ? [] : [job.uses]),
    ...(job.steps ?? []).flatMap((step) => step.uses ?? []),
  ]);

const WORKFLOWS: [string, string, IntegrationId[]][] = [
  ['ci', 'ci.yml', ['github-ci']],
  ['nightly', 'nightly.yml', ['github-ci', 'nightly']],
  ['security', 'security.yml', ['trivy']],
  ['evals', 'eval.yml', ['github-ci', 'evals-manual']],
];

describe('success cases', () => {
  it('holds a 40-lowercase-hex commit for every action', () => {
    // ARRANGE
    const commits = Object.values(ACTION_PINS).map((pin) => pin.commit);

    // ACT
    const bad = commits.filter((commit) => !/^[0-9a-f]{40}$/.test(commit));

    // ASSERT
    expect(commits.length).toBeGreaterThan(0);
    expect(bad).toEqual([]);
  });

  it('holds a v<major>.<minor>.<patch> version for every action', () => {
    // ARRANGE
    const versions = Object.values(ACTION_PINS).map((pin) => pin.version);

    // ACT
    const bad = versions.filter((version) => !/^v\d+\.\d+\.\d+$/.test(version));

    // ASSERT
    expect(bad).toEqual([]);
  });

  it.each(WORKFLOWS)(
    'renders every %s uses line as a pinned table entry with its version comment',
    async (_name, file, integrations) => {
      // ARRANGE
      const text = await render(file, integrations);

      // ACT
      const lines = usesLines(text);

      // ASSERT
      expect(lines.length).toBeGreaterThan(0);
      expect(lines.filter((line) => !ALLOWED_USES.includes(line))).toEqual([]);
    },
  );

  it.each(WORKFLOWS)(
    'parses %s as YAML with each uses value as repository@commit',
    async (_name, file, integrations) => {
      // ARRANGE
      const text = await render(file, integrations);
      const pinned = Object.values(ACTION_PINS).map((pin) => `${pin.repository}@${pin.commit}`);

      // ACT
      const values = parsedUses(text);

      // ASSERT
      expect(values.length).toBeGreaterThan(0);
      expect(values.filter((value) => !pinned.includes(value))).toEqual([]);
    },
  );

  it.each(['ci.yml', 'release.yml'])(
    'pins every uses line of its own %s as a table entry with its version comment',
    (file) => {
      // ARRANGE
      const text = readFileSync(join(sourceTreeRoot(), '.github/workflows', file), 'utf8');

      // ACT
      const lines = usesLines(text);

      // ASSERT
      expect(lines.length).toBeGreaterThan(0);
      expect(lines.filter((line) => !ALLOWED_USES.includes(line))).toEqual([]);
    },
  );
});

describe('failure cases', () => {
  it('reports a rendered uses line that is tag-pinned instead of table-pinned', async () => {
    // ARRANGE
    const { repository, commit, version } = ACTION_PINS.checkout;
    const tagged = 'uses: actions/checkout@v7';
    const expectedOffending = [tagged];
    const text = (await render('ci.yml', ['github-ci'])).replace(`uses: ${repository}@${commit} # ${version}`, tagged);

    // ACT
    const offending = usesLines(text).filter((line) => !ALLOWED_USES.includes(line));

    // ASSERT
    expect(offending).toEqual(expectedOffending);
  });
});

describe('edge cases', () => {
  it('holds each repository once', () => {
    // ARRANGE
    const repositories = Object.values(ACTION_PINS).map((pin) => pin.repository);

    // ACT
    const distinct = new Set(repositories);

    // ASSERT
    expect(distinct.size).toBe(repositories.length);
  });
});
