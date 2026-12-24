import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { ProcessResult } from '@hancrafted/kernel';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { NPX_STUB, PROBE_SUITE_SETTINGS } from '../testing/collection-probe.ts';
import { cliRunner } from '../testing/host-ports.ts';

const repoRoot = path.resolve(import.meta.dirname, '../../..');
const hancrafted = cliRunner({ node: process.execPath, main: path.resolve(repoRoot, '../cli/src/main.ts') });
const probeRepo = path.join(repoRoot, `.collection-probe-${process.pid}`);
const evalRepo = path.join(probeRepo, 'package');
const stubs = path.join(probeRepo, 'stubs');
const state = path.join(probeRepo, 'state');
const operatorHome = path.join(probeRepo, 'operator');
const suite = 'probe';
const suiteFolder = path.join(evalRepo, 'evals/skills', suite);
const results = path.join(suiteFolder, 'results');
const principles = ['principle-held-back', 'principle-problem-decomposition', 'principle-shift-left'];
const SETUP_TIMEOUT_MILLISECONDS = Math.round(180_000 * inject('timeoutScale'));
const ROWS_FAILED = 1;

const COPILOT_STUB = `#!/usr/bin/env bash
set -euo pipefail
printf '%s\\n' "$*" >>"$STUB_STATE/copilot.log"
while (($#)); do
  if [[ $1 == -p ]]; then message=$2; fi
  shift
done
run=1
while ! mkdir "$STUB_STATE/$message-$run" 2>/dev/null; do run=$((run + 1)); done
skill=principle-shift-left
if [[ $message == neighbour ]]; then skill=principle-problem-decomposition; fi
if [[ $message == neighbour && $run == "\${STUB_LEAK_RUN:-}" ]]; then skill=principle-shift-left; fi
success=true
if [[ $message == needs && -n \${STUB_FAILED_LOAD:-} ]]; then success=false; fi
seen=$({ ls "$COPILOT_HOME/skills" .agents/skills 2>/dev/null || true; } | grep -v ':$' | grep . | sort | tr '\\n' ' ')
mkdir -p docs
printf 'plan\\n' >docs/plan.md
printf 'touched\\n' >>.agents/skills/principle-shift-left/SKILL.md
printf 'touched\\n' >>skills-lock.json
if [[ $message == needs && $run == "\${STUB_SKIP_RUN:-}" ]]; then
  :
else
  printf '{"type":"tool.execution_start","data":{"toolCallId":"c1","toolName":"skill","arguments":{"skill":"%s"}}}\\n' "$skill"
  printf '{"type":"tool.execution_complete","data":{"toolCallId":"c1","success":%s,"result":{"content":"private result"}}}\\n' "$success"
fi
printf '{"type":"assistant.message","data":{"content":"seen=%s home=%s"}}\\n' "$seen" "$COPILOT_HOME"
`;

const git = (...args: string[]): string =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], {
    cwd: probeRepo,
    encoding: 'utf8',
  }).trim();

function write(file: string, text: string, mode = 0o644): void {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text, { mode });
}

const config = (install: string): string => `providers:
  - id: hancrafted:provider
    label: copilot
    config:
      agent: copilot
${install}
${PROBE_SUITE_SETTINGS}`;

const COLLECTION = '      skills:\n        from: skills/principles\n        except: [principle-held-back]';

const probeCase = (id: string, message: string, type: string) => ({
  description: `${id} · ${message}`,
  vars: { message },
  assert: [{ type, value: 'principle-shift-left' }],
  metadata: { id, suite: 'load', why: 'Probes whether a skill load is recorded and graded.' },
});

function makeProbeRepo(): string {
  for (const name of principles) write(path.join(probeRepo, 'skills/principles', name, 'SKILL.md'), `${name}\n`);
  git('init', '-q');
  git('add', 'skills');
  git('commit', '-q', '-m', 'principles');
  write(path.join(suiteFolder, 'promptfooconfig.yaml'), config(COLLECTION));
  const cases = [probeCase('PRB01', 'needs', 'skill-used'), probeCase('PRB02', 'neighbour', 'not-skill-used')];
  write(path.join(suiteFolder, 'cases/load/load.json'), JSON.stringify(cases));
  write(path.join(stubs, 'npx'), NPX_STUB, 0o755);
  write(path.join(stubs, 'copilot'), COPILOT_STUB, 0o755);
  write(path.join(operatorHome, 'skills/personal-skill/SKILL.md'), 'personal\n');
  return git('rev-parse', 'HEAD');
}

const environment = (extra: Record<string, string> = {}): Record<string, string> => ({
  PATH: `${stubs}:${path.dirname(process.execPath)}:/usr/bin:/bin`,
  HOME: operatorHome,
  COPILOT_HOME: operatorHome,
  TMPDIR: tmpdir(),
  EVALS_COPILOT_BIN: path.join(stubs, 'copilot'),
  STUB_STATE: state,
  ...extra,
});

async function runProbe(args: string[], extra: Record<string, string> = {}): Promise<ProcessResult> {
  rmSync(state, { recursive: true, force: true });
  mkdirSync(state, { recursive: true });
  return hancrafted(['eval', suite, '--repo', evalRepo, ...args], { cwd: repoRoot, variables: environment(extra) });
}

interface Stored {
  readonly error?: string;
  readonly response: { readonly output: string; readonly metadata: Record<string, unknown> };
}

const latest = (): string => path.join(results, readdirSync(results).sort().at(-1) ?? '');
const report = (folder: string): string => readFileSync(path.join(folder, 'report.md'), 'utf8');
const rows = (folder: string): Stored[] =>
  JSON.parse(readFileSync(path.join(folder, 'promptfoo.json'), 'utf8')).results.results;
const log = (name: string): string[] => readFileSync(path.join(state, name), 'utf8').trim().split('\n');
const verdict = (text: string, id: string, message: string): string =>
  text.split('\n').find((line) => line.startsWith(`| copilot | ${id} · ${message} | (all graders)`)) ?? '';

interface Seen {
  readonly run: ProcessResult;
  readonly folder: string;
  readonly report: string;
  readonly rows: Stored[];
  readonly npx: string[];
  readonly copilot: string[];
}

async function seen(args: string[], extra: Record<string, string> = {}): Promise<Seen> {
  const run = await runProbe(args, extra);
  const folder = latest();
  return { run, folder, report: report(folder), rows: rows(folder), npx: log('npx.log'), copilot: log('copilot.log') };
}

let tested: string;
let mixed: Seen;

beforeAll(async () => {
  tested = makeProbeRepo();
  mixed = await seen([], { STUB_SKIP_RUN: '2', STUB_LEAK_RUN: '3' });
}, SETUP_TIMEOUT_MILLISECONDS);

afterAll(() => {
  rmSync(probeRepo, { recursive: true, force: true });
});

describe('success cases', () => {
  it('passes both cases when every run loads the skill the case needs and no other', async () => {
    // ARRANGE
    const passed = '| 3/3 | 0 | pass@3 yes | pass^3 yes |';

    // ACT
    const clean = await seen([]);

    // ASSERT
    expect(clean.run.code, clean.run.stdout + clean.run.stderr).toBe(0);
    expect(verdict(clean.report, 'PRB01', 'needs')).toContain(passed);
    expect(verdict(clean.report, 'PRB02', 'neighbour')).toContain(passed);
  });

  it('shows the agent the collection without the excluded skill and without any personal skill', () => {
    // ARRANGE
    const visible = 'seen=principle-problem-decomposition principle-shift-left  home=';

    // ACT
    const outputs = mixed.rows.map((row) => row.response.output);

    // ASSERT
    expect(outputs).toHaveLength(6);
    for (const output of outputs) expect(output).toContain(visible);
    for (const output of outputs) expect(output).toMatch(/home=.*evals-.*\/\.eval\/agent-home$/);
  });

  it('adds the collection with the pinned skills CLI and its telemetry off, and asks Copilot for JSON events', () => {
    // ARRANGE
    const added =
      /^--yes skills@1\.9\.1 add \S+\/skills\/principles --skill \* --agent github-copilot --copy -y\|telemetry=1,1$/;

    // ACT
    const { npx, copilot } = mixed;

    // ASSERT
    expect(npx).toHaveLength(6);
    for (const call of npx) expect(call).toMatch(added);
    for (const call of copilot) expect(call).toContain('--output-format json');
  });

  it('records the skill loads and tool names, no tool result, and counts no installed file as changed', () => {
    // ARRANGE
    const changed = { 'docs/plan.md': 'plan\n' };
    const loaded = [{ name: 'principle-problem-decomposition' }];

    // ACT
    const metadata = mixed.rows.map((row) => row.response.metadata);

    // ASSERT
    for (const entry of metadata) expect(entry.files).toEqual(changed);
    expect(metadata.map((entry) => entry.skillCalls)).toContainEqual(loaded);
    expect(JSON.stringify(metadata)).not.toContain('private result');
  });

  it('names the tested commit in the report', () => {
    // ARRANGE
    const header = `Tested commit: \`${tested}\``;

    // ACT
    const text = mixed.report;

    // ASSERT
    expect(text).toContain(header);
  });

  it('re-grades stored outputs after a new commit and still names the commit they came from', async () => {
    // ARRANGE
    await runProbe([]);
    git('commit', '-q', '--allow-empty', '-m', 'later');
    const header = `Tested commit: \`${tested}\``;
    const passed = '| 3/3 | 0 |';

    // ACT
    const first = await runProbe(['--regrade']);
    const firstReport = report(latest());
    const second = await runProbe(['--regrade']);
    const secondReport = report(latest());
    git('reset', '-q', '--hard', tested);

    // ASSERT
    expect(first.code, first.stdout + first.stderr).toBe(0);
    expect(second.code, second.stdout + second.stderr).toBe(0);
    expect(firstReport).toContain(header);
    expect(secondReport).toContain(header);
    expect(verdict(secondReport, 'PRB01', 'needs')).toContain(passed);
  });
});

describe('failure cases', () => {
  it('fails a case when one of its three runs did not load the skill', () => {
    // ARRANGE
    const failed = '| 2/3 | 0 | pass@3 yes | pass^3 no |';

    // ACT
    const line = verdict(mixed.report, 'PRB01', 'needs');

    // ASSERT
    expect(mixed.run.code).toBe(ROWS_FAILED);
    expect(line).toContain(failed);
  });

  it('fails a neighbour case when one of its three runs loaded the skill', () => {
    // ARRANGE
    const failed = '| 2/3 | 0 | pass@3 yes | pass^3 no |';

    // ACT
    const line = verdict(mixed.report, 'PRB02', 'neighbour');

    // ASSERT
    expect(line).toContain(failed);
  });

  it('counts a load that reports failure as no load', async () => {
    // ARRANGE
    const failed = '| 0/3 | 0 | pass@3 no | pass^3 no |';

    // ACT
    const attempt = await seen([], { STUB_FAILED_LOAD: '1' });

    // ASSERT
    expect(attempt.run.code).toBe(ROWS_FAILED);
    expect(verdict(attempt.report, 'PRB01', 'needs')).toContain(failed);
  });

  it('errors the run when except names a skill the folder does not hold', async () => {
    // ARRANGE
    const file = path.join(suiteFolder, 'promptfooconfig.yaml');
    write(file, config(COLLECTION.replace('principle-held-back', 'principle-typo')));
    const reason = 'except names principle-typo, which skills/principles does not hold';

    // ACT
    const attempt = await runProbe([]);
    write(file, config(COLLECTION));

    // ASSERT
    expect(attempt.code).toBe(ROWS_FAILED);
    expect(readFileSync(path.join(latest(), 'promptfoo.json'), 'utf8')).toContain(reason);
  });

  it('errors every row, before the agent starts, when the skills CLI leaves out a skill the folder holds', async () => {
    // ARRANGE
    const reason = 'skills@1.9.1 left out principle-shift-left';

    // ACT
    const attempt = await runProbe([], { STUB_LEAVES_OUT: 'principle-shift-left' });
    const errors = rows(latest()).map((row) => row.error ?? '');

    // ASSERT
    expect(attempt.code).toBe(ROWS_FAILED);
    expect(errors).toHaveLength(6);
    for (const error of errors) expect(error).toContain(reason);
    expect(readdirSync(state)).toEqual(['npx.log']);
  });

  it('refuses a provider that names both a skill and a collection, before any agent runs', async () => {
    // ARRANGE
    const file = path.join(suiteFolder, 'promptfooconfig.yaml');
    write(file, config(`      skill: principle-shift-left\n${COLLECTION}`));
    const refusal = 'either skill';

    // ACT
    const attempt = await runProbe([]);
    write(file, config(COLLECTION));

    // ASSERT
    expect(attempt.code).toBe(ROWS_FAILED);
    expect(attempt.stderr).toContain(refusal);
    expect(readdirSync(state)).toEqual([]);
  });
});

describe('edge cases', () => {
  it('names the commit --ref picked, not HEAD', async () => {
    // ARRANGE
    git('commit', '-q', '--allow-empty', '-m', 'later');
    const header = `Tested commit: \`${tested}\``;

    // ACT
    const older = await seen(['--ref', tested]);
    git('reset', '-q', '--hard', tested);

    // ASSERT
    expect(older.report).toContain(header);
  });

  it('warns about an uncommitted change in the collection folder', async () => {
    // ARRANGE
    const dirty = path.join(probeRepo, 'skills/principles/principle-shift-left/SKILL.md');
    write(dirty, 'an edit that is not committed\n');
    const warned = 'skills/principles has uncommitted changes: skills/principles/principle-shift-left/SKILL.md';

    // ACT
    const attempt = await runProbe([]);
    git('checkout', '--', 'skills');

    // ASSERT
    expect(attempt.stderr).toContain(warned);
  });
});
