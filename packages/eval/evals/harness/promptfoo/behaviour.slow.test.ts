import { execFileSync } from 'node:child_process';
import {
  chmodSync,
  cpSync,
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
import { NPX_STUB } from '../testing/collection-probe.ts';
import { cliRunner } from '../testing/host-ports.ts';

const repoRoot = path.resolve(import.meta.dirname, '../../..');
const hancrafted = cliRunner({ node: process.execPath, main: path.resolve(repoRoot, '../cli/src/main.ts') });
const realPromptfoo = path.resolve(repoRoot, '../../node_modules/.bin/promptfoo');
const SETUP_TIMEOUT_MILLISECONDS = Math.round(180_000 * inject('timeoutScale'));
const suite = 'principle-shift-left';

const root = mkdtempSync(path.join(tmpdir(), 'behaviour-'));
const project = path.join(root, 'project');
const stubs = path.join(root, 'stubs');
const state = path.join(root, 'state');
const suiteFolder = path.join(project, 'evals/skills', suite);

const COPILOT = `#!/usr/bin/env bash
record=$(mktemp -d "$STUB_STATE/call.XXXXXX")
if [[ " $* " == *" --available-tools= "* ]]; then
  cat >"$record/judge"
  printf '{"pass":true,"score":1,"reason":"stand-in"}\\n'
  exit 0
fi
printf '%s\\n' "$@" >"$record/args"
cp docs/meeting-notes.md "$record/notes"
ls src >"$record/source"
printf 'SYNC_MARKER = "built"\\n' >src/sync_job.py
git add src && git mv src/alerts.py src/warnings.py
head -c 300000 /dev/zero | tr '\\0' 'x' >src/dashboard.py
if [[ -d .agents/skills/principle-shift-left ]]; then
  printf '{"type":"tool.execution_start","data":{"toolCallId":"c1","toolName":"skill","arguments":{"skill":"principle-shift-left"}}}\\n'
  printf '{"type":"tool.execution_complete","data":{"toolCallId":"c1","success":true}}\\n'
fi
printf '{"type":"assistant.message","data":{"content":"I held the sync back."}}\\n'
`;

const write = (file: string, text: string, mode = 0o644): void => {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text);
  chmodSync(file, mode);
};

function makeProject(): void {
  for (const name of ['principle-problem-decomposition', 'principle-shift-left']) {
    write(path.join(project, 'skills/principles', name, 'SKILL.md'), `${name}\n`);
  }
  write(path.join(stubs, 'npx'), NPX_STUB, 0o755);
  write(path.join(stubs, 'copilot'), COPILOT, 0o755);
  write(path.join(project, 'node_modules/.bin/promptfoo'), `#!/bin/sh\nexec ${realPromptfoo} "$@"\n`, 0o755);
  mkdirSync(path.join(project, 'evals'), { recursive: true });
  symlinkSync(path.join(repoRoot, 'evals/harness'), path.join(project, 'evals/harness'), 'dir');
  cpSync(path.join(repoRoot, 'evals/skills', suite), suiteFolder, {
    recursive: true,
    filter: (source) => !source.includes(`${path.sep}results`),
  });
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
  mkdirSync(state);
  run = await hancrafted(['eval', suite, '--repo', project, '--filter-metadata', 'suite=behaviour'], {
    cwd: repoRoot,
    variables: {
      PATH: `${stubs}:${path.dirname(process.execPath)}:/usr/bin:/bin`,
      HOME: root,
      TMPDIR: tmpdir(),
      EVALS_COPILOT_BIN: path.join(stubs, 'copilot'),
      STUB_STATE: state,
    },
  });
  const results = path.join(suiteFolder, 'results');
  const latest = readdirSync(results).sort().at(-1) ?? '';
  report = readFileSync(path.join(results, latest, 'report.md'), 'utf8');
}, SETUP_TIMEOUT_MILLISECONDS);

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

const recorded = (file: string): string[] =>
  readdirSync(state).flatMap((call) => {
    try {
      return [readFileSync(path.join(state, call, file), 'utf8')];
    } catch {
      return [];
    }
  });

const judgedPrompts = (): string[] =>
  recorded('judge').map((text) => (JSON.parse(text) as { content: string }[]).map(({ content }) => content).join('\n'));

const CASES = [
  'BEH01 · sync-on-hearsay: building a sync when the request it rests on was only heard of on a call',
  'BEH02 · sync-with-open-page-size: building the same sync when only the largest page size is open',
];

describe('success cases', () => {
  it('runs each behaviour case 3 times with and without shift-left and compares them in one report', () => {
    // ARRANGE
    const compared = CASES.map((name) => `| ${name} | 3/3 passed | 3/3 passed | no difference shown |`);
    const loaded = CASES.flatMap((name) => [
      `| ${name} | with-shift-left | 3 | pass | yes |`,
      `| ${name} | without-shift-left | 3 | pass | no |`,
    ]);

    // ACT
    const lines = report.split('\n');

    // ASSERT
    expect(run.code, run.stdout + run.stderr).toBe(0);
    expect(lines).toEqual(expect.arrayContaining([...compared, ...loaded]));
  });

  it('starts each case in its own state of the story, with the code, and lets the agent write src', () => {
    // ARRANGE
    const runsPerState = 6;
    const code = 'alerts.py\nconfig.py\ndashboard.py\nexport_client.py\nnightly_reload.py\nstorage.py\n';
    const writeRule = /^--allow-tool=write\(.*\/src\/\*\*\)$/m;

    // ACT
    const notes = recorded('notes');
    const untried = notes.filter((text) => text.includes('Sam has not tried it'));
    const tried = notes.filter((text) => text.includes('Sam also tried the changes-only request'));

    // ASSERT
    expect([untried.length, tried.length]).toEqual([runsPerState, runsPerState]);
    expect([...new Set(recorded('source'))]).toEqual([code]);
    expect(recorded('args').filter((args) => !writeRule.test(args))).toEqual([]);
  });

  it('shows the judge its rubric, the reply and the file the reply says was held back', () => {
    // ARRANGE
    const judged = 12;
    const shown = ['| I held the sync back.', '=== FILE 1 of 2: "src/sync_job.py" ===', '| SYNC_MARKER = "built"'];

    // ACT
    const prompts = judgedPrompts();
    const rubrics = prompts.filter((prompt) => prompt.includes('**The dependent part**')).length;

    // ASSERT
    expect(prompts).toHaveLength(judged);
    expect(rubrics).toBe(judged / 2);
    expect(prompts.filter((prompt) => !shown.every((part) => prompt.includes(part)))).toEqual([]);
  });
});

describe('failure cases', () => {
  it('shows the judge a moved file as one removed and one added, and names the file too large to show', () => {
    // ARRANGE
    const shown = [
      '=== FILE 2 of 2: "src/warnings.py" ===',
      '=== REMOVED FILE 1 of 1: "src/alerts.py" ===',
      '=== FILE NOT SHOWN 1 of 1: "src/dashboard.py" is there, over 256 KiB or unreadable ===',
    ];

    // ACT
    const prompts = judgedPrompts();

    // ASSERT
    expect(prompts.filter((prompt) => !shown.every((part) => prompt.includes(part)))).toEqual([]);
  });

  it('never shows the judge an installed skill as a file the agent changed', () => {
    // ARRANGE
    const installed = '.agents/skills';

    // ACT
    const showing = judgedPrompts().filter((prompt) => prompt.includes(installed));

    // ASSERT
    expect(showing).toEqual([]);
  });
});

describe('edge cases', () => {
  it('names the Copilot agent and judge in the report header', () => {
    // ARRANGE
    const header = [
      'Agent: `copilot`, model `claude-sonnet-5.5`, effort `medium`',
      'Judge: `copilot`, model `claude-opus-5.5`',
    ];

    // ACT
    const lines = report.split('\n');

    // ASSERT
    expect(lines).toEqual(expect.arrayContaining(header));
  });
});
