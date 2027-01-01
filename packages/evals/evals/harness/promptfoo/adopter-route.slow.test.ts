import { execFileSync } from 'node:child_process';
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';

import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';

import { cliRunner } from '../testing/host-ports.ts';
import { PROMPTFOO_BUILT_AGAINST, PROMPTFOO_INSTALL } from './promptfoo-version.pure.ts';

const repoRoot = path.resolve(import.meta.dirname, '../../..');
const hancrafted = cliRunner({ node: process.execPath, main: path.resolve(repoRoot, '../cli/src/main.ts') });
const standIn = path.join(repoRoot, '../host/assets/fake-cli.sh');
const realPromptfoo = path.resolve(repoRoot, '../../node_modules/.bin/promptfoo');
const environment = {
  PATH: `${path.dirname(process.execPath)}:/usr/bin:/bin`,
  HOME: homedir(),
  XDG_CONFIG_HOME: path.join(repoRoot, 'node_modules/.absent-user-settings'),
  TMPDIR: tmpdir(),
};
const SETUP_TIMEOUT_MILLISECONDS = Math.round(120_000 * inject('timeoutScale'));

const root = mkdtempSync(path.join(tmpdir(), 'adopter-route-'));
const suiteIn = (project: string, suite: string): string => path.join(project, 'evals/skills', suite);
const resultsOf = (project: string, suite: string): string => path.join(suiteIn(project, suite), 'results');

const git = (cwd: string, ...args: string[]): string =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, encoding: 'utf8' });

const copySuite = (project: string, suite: string, transform: (config: string) => string): void => {
  cpSync(path.join(repoRoot, 'evals/harness/smoke'), suiteIn(project, suite), {
    recursive: true,
    filter: (source) => !source.includes(`${path.sep}results`),
  });
  const config = path.join(suiteIn(project, suite), 'promptfooconfig.yaml');
  writeFileSync(config, transform(readFileSync(config, 'utf8')));
};

const COPILOT_PROVIDER =
  '  - id: hancrafted:provider\n    label: copilot\n    config:\n      agent: copilot\n      skill: sample-skill\n';

const withCopilot = (config: string): string =>
  config
    .replace('label: fake\n    config:\n      agent: fake', 'label: claude\n    config:\n      agent: claude')
    .replace('prompts:', `${COPILOT_PROVIDER}prompts:`);

const promptfooLink = (project: string, script: string): void => {
  const bin = path.join(project, 'node_modules/.bin');
  mkdirSync(bin, { recursive: true });
  writeFileSync(path.join(bin, 'promptfoo'), script);
  chmodSync(path.join(bin, 'promptfoo'), 0o755);
};

const REAL = `#!/bin/sh\nexec ${realPromptfoo} "$@"\n`;
const OTHER_VERSION = `#!/bin/sh\n[ "$1" = "--version" ] && echo 0.99.0 && exit 0\nexec ${realPromptfoo} "$@"\n`;

function makeProject(name: string, promptfoo: string | undefined): string {
  const project = path.join(root, name);
  cpSync(path.join(repoRoot, 'evals/harness/testing/skills/sample-skill'), path.join(project, 'skills/sample-skill'), {
    recursive: true,
  });
  mkdirSync(path.join(project, 'evals'), { recursive: true });
  symlinkSync(path.join(repoRoot, 'evals/harness'), path.join(project, 'evals/harness'), 'dir');
  copySuite(project, 'two-agents', withCopilot);
  copySuite(project, 'plain', (config) => config);
  copySuite(project, 'legacy-id', (config) =>
    config.replace('hancrafted:provider', 'file://../../harness/promptfoo/provider.ts'),
  );
  if (promptfoo !== undefined) promptfooLink(project, promptfoo);
  git(project, 'init', '-q');
  git(project, 'add', 'skills');
  git(project, 'commit', '-q', '-m', 'skill');
  return project;
}

interface Options {
  args?: string[];
  variables?: Record<string, string>;
}

const run = (project: string, suite: string, { args = [], variables = {} }: Options = {}) =>
  hancrafted(['evals', suite, '--repo', project, ...args], {
    cwd: repoRoot,
    variables: { ...environment, ...variables },
  });

let installed = '';
let bare = '';
let other = '';

beforeAll(() => {
  installed = makeProject('installed', REAL);
  bare = makeProject('bare', undefined);
  other = makeProject('other', OTHER_VERSION);
}, SETUP_TIMEOUT_MILLISECONDS);

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('success cases', () => {
  describe('offline route', () => {
    it('runs a suite that names claude and copilot with a stand-in claude and --filter-providers, without EVALS_LIVE', async () => {
      // ARRANGE
      const args = ['--', '--filter-providers', '^claude$'];

      // ACT
      const outcome = await run(installed, 'two-agents', { args, variables: { EVALS_CLAUDE_BIN: standIn } });

      // ASSERT
      expect(outcome.stderr).toBe('');
      expect(outcome).toMatchObject({ code: 0 });
    });

    it('runs a suite whose provider id is the old file:// path', async () => {
      // ARRANGE
      const suite = 'legacy-id';

      // ACT
      const outcome = await run(installed, suite);

      // ASSERT
      expect(outcome).toMatchObject({ code: 0 });
    });
  });
});

describe('failure cases', () => {
  describe('offline route', () => {
    it('still refuses the copilot provider that no filter drops, and leaves no results folder behind', async () => {
      // ARRANGE
      const variables = { EVALS_CLAUDE_BIN: standIn };

      // ACT
      const outcome = await run(bare, 'two-agents', { variables });

      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.stderr).toContain('real copilot CLI');
      expect(existsSync(resultsOf(bare, 'two-agents'))).toBe(false);
    });
  });

  describe('promptfoo lookup', () => {
    it('names the install command and the version when promptfoo is not installed, and leaves no results folder', async () => {
      // ARRANGE
      const suite = 'plain';

      // ACT
      const outcome = await run(bare, suite);

      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.stderr).toContain(PROMPTFOO_INSTALL);
      expect(outcome.stderr).toContain(PROMPTFOO_BUILT_AGAINST);
      expect(existsSync(resultsOf(bare, suite))).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('promptfoo version', () => {
    it('warns on stderr when the installed promptfoo is not the one the harness is built against, and still runs', async () => {
      // ARRANGE
      // ACT
      const outcome = await run(other, 'plain');

      // ASSERT
      expect(outcome.stderr).toContain('promptfoo 0.99.0 is installed');
      expect(outcome.stderr).toContain(`built against ${PROMPTFOO_BUILT_AGAINST}`);
      expect(outcome).toMatchObject({ code: 0 });
    });
  });
});
