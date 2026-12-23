import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import type { ProcessResult } from '@hancrafted/kernel';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { cliRunner } from '../testing/host-ports.ts';

const repoRoot = path.resolve(import.meta.dirname, '../../..');
const hancrafted = cliRunner({ node: process.execPath, main: path.resolve(repoRoot, '../cli/src/main.ts') });
const realPromptfoo = path.resolve(repoRoot, '../../node_modules/.bin/promptfoo');
const SETUP_TIMEOUT_MILLISECONDS = Math.round(120_000 * inject('timeoutScale'));

const root = mkdtempSync(path.join(tmpdir(), 'writable-'));
const project = path.join(root, 'project');
const bin = path.join(root, 'bin');
const log = path.join(root, 'log');

const COPILOT = `#!/bin/bash
printf '%s\\0' "$@" > "$LOG/args-$$"
pwd -P > "$LOG/cwd-$$"
mkdir -p src
printf 'made' > src/made.py
printf 'done'
`;

const executable = (file: string, text: string): void => {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text);
  chmodSync(file, 0o755);
};

function writeSuite(suite: string, extra: object): void {
  const folder = path.join(project, 'evals/skills', suite);
  mkdirSync(path.join(folder, 'cases/build'), { recursive: true });
  writeFileSync(
    path.join(folder, 'promptfooconfig.yaml'),
    JSON.stringify({
      providers: [
        { id: 'hancrafted:provider', label: 'agent', config: { agent: 'copilot', skill: 'probe', ...extra } },
      ],
      prompts: ['{{message}}'],
      tests: 'file://cases/*/*.json',
    }),
  );
  const testCase = {
    description: 'BLD01 · build',
    vars: { message: 'build' },
    assert: [{ type: 'contains', value: 'done' }],
    metadata: { id: 'BLD01', suite: 'build', why: 'what the agent may write' },
  };
  writeFileSync(path.join(folder, 'cases/build/build.json'), JSON.stringify([testCase]));
}

const git = (...args: string[]): string =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: project, encoding: 'utf8' });

function makeProject(): void {
  executable(path.join(bin, 'copilot'), COPILOT);
  executable(path.join(project, 'node_modules/.bin/promptfoo'), `#!/bin/sh\nexec ${realPromptfoo} "$@"\n`);
  mkdirSync(path.join(project, 'skills/probe'), { recursive: true });
  writeFileSync(path.join(project, 'skills/probe/SKILL.md'), '---\nname: probe\n---\n');
  writeSuite('asks', { writable: ['src'] });
  writeSuite('does-not-ask', {});
  git('init', '-q');
  git('add', 'skills');
  git('commit', '-q', '-m', 'probe');
}

interface Run {
  readonly outcome: ProcessResult;
  readonly writeRules: string[];
  readonly starts: number;
}

async function evaluate(suite: string): Promise<Run> {
  rmSync(log, { recursive: true, force: true });
  mkdirSync(log);
  const outcome = await hancrafted(['eval', suite, '--repo', project], {
    cwd: repoRoot,
    variables: {
      PATH: `${bin}:${path.dirname(process.execPath)}:/usr/bin:/bin`,
      HOME: homedir(),
      TMPDIR: tmpdir(),
      LOG: log,
      EVALS_COPILOT_BIN: path.join(bin, 'copilot'),
    },
  });
  const calls = readdirSync(log).filter((name) => name.startsWith('args-'));
  const [call = ''] = calls;
  const workspace = calls.length === 0 ? '' : readFileSync(path.join(log, call.replace('args', 'cwd')), 'utf8').trim();
  const args = calls.length === 0 ? [] : readFileSync(path.join(log, call), 'utf8').split('\0');
  const writeRules = args
    .filter((argument) => argument.startsWith('--allow-tool=write('))
    .map((argument) => argument.replace(workspace, '<workspace>'));
  return { outcome, writeRules, starts: calls.length };
}

const changedFilesOf = (suite: string): Record<string, string> => {
  const results = path.join(project, 'evals/skills', suite, 'results');
  const latest = readdirSync(results).sort().at(-1) ?? '';
  const saved = JSON.parse(readFileSync(path.join(results, latest, 'promptfoo.json'), 'utf8'));
  return saved.results.results[0].response.metadata.files;
};

const writeRule = (folder: string): string => `--allow-tool=write(<workspace>/${folder}/**)`;

let asking: Run;
let notAsking: Run;

beforeAll(async () => {
  makeProject();
  asking = await evaluate('asks');
  notAsking = await evaluate('does-not-ask');
}, SETUP_TIMEOUT_MILLISECONDS);

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('success cases', () => {
  it('lets Copilot write to the source folder, .scratch and docs of the workspace and nowhere else', () => {
    // ARRANGE
    const rules = [writeRule('.scratch'), writeRule('docs'), writeRule('src')];

    // ACT
    const { writeRules, outcome } = asking;

    // ASSERT
    expect(outcome.code, outcome.stdout + outcome.stderr).toBe(0);
    expect(writeRules).toEqual(rules);
  });

  it('stores the file the agent created in the source folder among the changed files', () => {
    // ARRANGE
    const created = { 'src/made.py': 'made' };

    // ACT
    const files = changedFilesOf('asks');

    // ASSERT
    expect(files).toEqual(created);
  });
});

describe('failure cases', () => {
  it.each(['/etc', '../outside', '.', 'src/**', 'src)'])(
    'refuses the writable folder %s before any agent starts',
    async (folder) => {
      // ARRANGE
      const suite = 'escapes';
      writeSuite(suite, { writable: [folder] });

      // ACT
      const refused = await evaluate(suite);

      // ASSERT
      expect(refused.outcome.code).toBe(1);
      expect(refused.outcome.stderr).toContain('optionally writable');
      expect(refused.starts).toBe(0);
    },
  );
});

describe('edge cases', () => {
  it('keeps the write rules at .scratch and docs for a suite that asks for no folder', () => {
    // ARRANGE
    const rules = [writeRule('.scratch'), writeRule('docs')];

    // ACT
    const { writeRules, outcome } = notAsking;

    // ASSERT
    expect(outcome.code, outcome.stdout + outcome.stderr).toBe(0);
    expect(writeRules).toEqual(rules);
  });
});
