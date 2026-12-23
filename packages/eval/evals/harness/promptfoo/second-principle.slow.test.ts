import { execFileSync } from 'node:child_process';
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { ProcessResult } from '@hancrafted/kernel';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { NPX_STUB, PROBE_SUITE_SETTINGS } from '../testing/collection-probe.ts';
import { cliRunner } from '../testing/host-ports.ts';

const repoRoot = path.resolve(import.meta.dirname, '../../..');
const hancrafted = cliRunner({ node: process.execPath, main: path.resolve(repoRoot, '../cli/src/main.ts') });
const realPromptfoo = path.resolve(repoRoot, '../../node_modules/.bin/promptfoo');
const SETUP_TIMEOUT_MILLISECONDS = Math.round(120_000 * inject('timeoutScale'));
const principle = 'principle-verification-by-design';

const root = mkdtempSync(path.join(tmpdir(), 'second-principle-'));
const project = path.join(root, 'project');
const stubs = path.join(root, 'stubs');
const suiteFolder = path.join(project, 'evals/skills', principle);

const GRADER = `import { verdict } from '../../../../../harness/graders/verdict.pure.ts';

export default (output) => verdict(output.includes('skill=${principle}'), 'looks for the principle in the reply');
`;

const provider = (label: string, lines: string): string => `  - id: hancrafted:provider
    label: ${label}
    config:
      agent: fake
      skills:
        from: skills/principles
${lines}`;

const CONFIG = `providers:
${provider('with', '')}${provider('without', `        except: [${principle}]\n      baselineFor: with\n`)}${PROBE_SUITE_SETTINGS}`;

const CASE = {
  description: 'VBD01 · plan-the-evidence: a claim that needs its evidence designed',
  vars: { message: 'Ship it.', fixture: 'claim-unproven' },
  assert: [{ type: 'javascript', value: 'file://graders/code/names-the-principle/grade.ts' }],
  metadata: { id: 'VBD01', suite: 'evidence', why: 'Shows that a second principle needs only its own eval folder.' },
};

const write = (file: string, text: string, mode = 0o644): void => {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text);
  chmodSync(file, mode);
};

function makeProject(): void {
  for (const name of ['principle-shift-left', principle]) {
    write(path.join(project, 'skills/principles', name, 'SKILL.md'), `${name}\n`);
  }
  write(path.join(suiteFolder, 'promptfooconfig.yaml'), CONFIG);
  write(path.join(suiteFolder, 'cases/evidence/evidence.json'), JSON.stringify([CASE]));
  write(path.join(suiteFolder, 'fixtures/claim-unproven/NOTE.md'), 'A claim.\n');
  write(path.join(suiteFolder, 'graders/code/names-the-principle/grade.ts'), GRADER);
  write(path.join(stubs, 'npx'), NPX_STUB, 0o755);
  write(path.join(project, 'node_modules/.bin/promptfoo'), `#!/bin/sh\nexec ${realPromptfoo} "$@"\n`, 0o755);
  symlinkSync(path.join(repoRoot, 'evals/harness'), path.join(project, 'evals/harness'), 'dir');
  for (const args of [
    ['init', '-q'],
    ['add', 'skills'],
    ['commit', '-q', '-m', 'principles'],
  ]) {
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: project });
  }
}

let run: ProcessResult;
let report: string;

beforeAll(async () => {
  makeProject();
  const state = path.join(root, 'state');
  mkdirSync(state);
  run = await hancrafted(['eval', principle, '--repo', project], {
    cwd: repoRoot,
    variables: { PATH: `${stubs}:${path.dirname(process.execPath)}:/usr/bin:/bin`, HOME: root, STUB_STATE: state },
  });
  const results = path.join(suiteFolder, 'results');
  const latest = readdirSync(results).sort().at(-1) ?? '';
  report = readFileSync(path.join(results, latest, 'report.md'), 'utf8');
}, SETUP_TIMEOUT_MILLISECONDS);

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('success cases', () => {
  it('reports an eval of a second principle that brings only its own config, case, fixture and grader', () => {
    // ARRANGE
    const compared = `| ${CASE.description} | 3/3 passed | 0/3 passed | passes with ${principle}, not without it; ${principle} was never loaded, so at most its description can have had an effect |`;

    // ACT
    const lines = report.split('\n');

    // ASSERT
    expect(lines).toContain(compared);
    expect(lines).toContain('Agent: `fake`');
  });
});

describe('failure cases', () => {
  it('fails no run for the side without the principle failing', () => {
    // ARRANGE
    const failedWithout = `| without | ${CASE.description} | (all graders) | 0/3 |`;

    // ACT
    const { code } = run;

    // ASSERT
    expect(report).toContain(failedWithout);
    expect(code, run.stdout + run.stderr).toBe(0);
  });
});

describe('edge cases', () => {
  it('names no judge for a config that declares none', () => {
    // ARRANGE
    const judge = /^Judge:/m;

    // ACT
    const found = judge.test(report);

    // ASSERT
    expect(found).toBe(false);
  });
});
