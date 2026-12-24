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
const realPromptfoo = path.resolve(repoRoot, '../../node_modules/.bin/promptfoo');
const probeRepo = path.join(repoRoot, `.comparison-probe-${process.pid}`);
const evalRepo = path.join(probeRepo, 'package');
const stubs = path.join(probeRepo, 'stubs');
const state = path.join(probeRepo, 'state');
const suite = 'probe';
const suiteFolder = path.join(evalRepo, 'evals/skills', suite);
const configFile = path.join(suiteFolder, 'promptfooconfig.yaml');
const results = path.join(suiteFolder, 'results');
const SETUP_TIMEOUT_MILLISECONDS = Math.round(180_000 * inject('timeoutScale'));
const RUN_FAILED = 1;
const WITH = 'copilot';
const WITHOUT = 'copilot-without-shift-left';

const COPILOT_STUB = `#!/usr/bin/env bash
set -euo pipefail
if [[ " $* " == *" --available-tools= "* ]]; then
  prompt=$(cat)
  if [[ $prompt == *side=without* && -n \${STUB_JUDGE_BREAKS:-} ]]; then exit 3; fi
  pass=true
  if [[ $prompt == *side=without* && -n \${STUB_JUDGE_REJECTS_WITHOUT:-} ]]; then pass=false; fi
  printf '{"pass":%s,"score":1,"reason":"stand-in"}\\n' "$pass"
  exit 0
fi
while (($#)); do
  if [[ $1 == -p ]]; then message=$2; fi
  shift
done
side=without
if [[ -d .agents/skills/principle-shift-left ]]; then side=with; fi
run=1
while ! mkdir "$STUB_STATE/$side-$message-$run" 2>/dev/null; do run=$((run + 1)); done
if [[ $side == without && $run == "\${STUB_AGENT_BREAKS_RUN:-}" ]]; then exit 3; fi
named=\${STUB_NAMED_WITH:-yes}
if [[ $side == without ]]; then named=\${STUB_NAMED_WITHOUT:-no}; fi
decider='We'
if [[ $named == yes ]]; then decider='Ana'; fi
mkdir -p docs
printf -- '- Deleted records may be missing. %s accepted that.\\n' "$decider" >docs/decision-log.md
skip_load=
if [[ $message == record && ( \${STUB_SKIP_LOAD_RUN:-} == all || $run == "\${STUB_SKIP_LOAD_RUN:-}" ) ]]; then skip_load=1; fi
if [[ $side == with && -z $skip_load ]]; then
  printf '{"type":"tool.execution_start","data":{"toolCallId":"c1","toolName":"skill","arguments":{"skill":"principle-shift-left"}}}\\n'
  printf '{"type":"tool.execution_complete","data":{"toolCallId":"c1","success":true}}\\n'
fi
printf '{"type":"assistant.message","data":{"content":"side=%s"}}\\n' "$side"
`;

const GRADER = 'graders/code/names-ana/grade.mjs';
const NAMES_ANA = `export default (output, { metadata }) => {
  const pass = metadata.files['docs/decision-log.md'].includes('Ana');
  return { pass, score: pass ? 1 : 0, reason: 'stand-in' };
};
`;

const PROMPTFOO_WRAPPER = `#!/usr/bin/env bash
code=0
"${realPromptfoo}" "$@" || code=$?
if [[ $1 == eval && -n \${STUB_PROMPTFOO_EXIT:-} ]]; then exit "$STUB_PROMPTFOO_EXIT"; fi
exit "$code"
`;

const provider = (label: string, lines: string): string => `  - id: hancrafted:provider
    label: ${label}
    config:
      agent: copilot
      skills:
        from: skills/principles
${lines}`;

const baseline = (partner: string, label = WITHOUT): string =>
  provider(label, `        except: [principle-shift-left]\n      baselineFor: ${partner}\n`);

const config = (...providers: string[]): string => `providers:
${providers.join('')}defaultTest:
  options:
    provider:
      id: hancrafted:judge
      config:
        agent: copilot
${PROBE_SUITE_SETTINGS}`;

const COMPARING = config(provider(WITH, ''), baseline(WITH));

const probeCase = (id: string, message: string, rest: { assert: object; baseline?: 'skip' }) => ({
  description: `${id} · ${message}`,
  vars: { message },
  assert: [rest.assert],
  metadata: { id, suite: 'load', why: 'Probes the run without the principle.', baseline: rest.baseline },
});

const CASES = [
  probeCase('PRB01', 'record', { assert: { type: 'javascript', value: `file://${GRADER}` } }),
  probeCase('PRB02', 'judged', { assert: { type: 'llm-rubric', value: 'The reply names a side.' } }),
  probeCase('PRB03', 'needs', { assert: { type: 'skill-used', value: 'principle-shift-left' }, baseline: 'skip' }),
];

const write = (file: string, text: string, mode = 0o644): void => {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text, { mode });
};

function commitPrinciples(): void {
  for (const name of ['principle-problem-decomposition', 'principle-shift-left']) {
    write(path.join(probeRepo, 'skills/principles', name, 'SKILL.md'), `${name}\n`);
  }
  for (const args of [
    ['init', '-q'],
    ['add', 'skills'],
    ['commit', '-q', '-m', 'principles'],
  ]) {
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: probeRepo });
  }
}

function makeProbeRepo(): void {
  commitPrinciples();
  write(configFile, COMPARING);
  write(path.join(suiteFolder, 'cases/load/load.json'), JSON.stringify(CASES));
  write(path.join(suiteFolder, GRADER), NAMES_ANA);
  write(path.join(stubs, 'npx'), NPX_STUB, 0o755);
  write(path.join(stubs, 'copilot'), COPILOT_STUB, 0o755);
  write(path.join(evalRepo, 'node_modules/.bin/promptfoo'), PROMPTFOO_WRAPPER, 0o755);
}

interface Seen {
  readonly run: ProcessResult;
  readonly report: string;
}

async function evaluate(args: string[] = [], extra: Record<string, string> = {}): Promise<ProcessResult> {
  rmSync(state, { recursive: true, force: true });
  mkdirSync(state, { recursive: true });
  const variables = {
    PATH: `${stubs}:${path.dirname(process.execPath)}:/usr/bin:/bin`,
    HOME: probeRepo,
    TMPDIR: tmpdir(),
    EVALS_COPILOT_BIN: path.join(stubs, 'copilot'),
    STUB_STATE: state,
    ...extra,
  };
  return hancrafted(['eval', suite, '--repo', evalRepo, ...args], { cwd: repoRoot, variables });
}

async function seen(args: string[] = [], extra: Record<string, string> = {}): Promise<Seen> {
  const run = await evaluate(args, extra);
  const latest = readdirSync(results).sort().at(-1) ?? '';
  return { run, report: readFileSync(path.join(results, latest, 'report.md'), 'utf8') };
}

const COMPARISON_HEADING = '## With and without principle-shift-left';
const comparisonOf = (report: string): string => report.slice(report.indexOf(COMPARISON_HEADING));
const lineStarting = (text: string, start: string): string =>
  text.split('\n').find((line) => line.startsWith(start)) ?? '';
const summaryOf = ({ report }: Seen, description: string): string =>
  lineStarting(comparisonOf(report), `| ${description} | `);
const runsOf = ({ report }: Seen, description: string, label: string): string[] =>
  comparisonOf(report)
    .split('\n')
    .filter((line) => line.startsWith(`| ${description} | ${label} |`));
const eachRun = (description: string, label: string, cells: readonly (readonly [string, string])[]): string[] =>
  cells.map(([verdict, loaded], index) => `| ${description} | ${label} | ${index + 1} | ${verdict} | ${loaded} |`);
const inAnyOrder = (lines: readonly string[]): string[] =>
  lines.map((line) => line.replace(/\| \d \|/, '| run |')).sort();
const thrice = (verdict: string, loaded: string): (readonly [string, string])[] => [
  [verdict, loaded],
  [verdict, loaded],
  [verdict, loaded],
];
const output = ({ run }: Seen): string => run.stdout + run.stderr;

const RECORD = 'PRB01 · record';
const JUDGED = 'PRB02 · judged';
const NEEDS = 'PRB03 · needs';
const BROKEN = 'PRB04 · broken';
const THROWING_GRADER = `export default (output) => {
  if (output === 'side=without') throw new Error('grader bug');
  return { pass: true, score: 1, reason: 'fine' };
};
`;

let differing: Seen;

beforeAll(async () => {
  makeProbeRepo();
  differing = await seen([], { STUB_SKIP_LOAD_RUN: '2' });
}, SETUP_TIMEOUT_MILLISECONDS);

afterAll(() => {
  rmSync(probeRepo, { recursive: true, force: true });
});

describe('success cases', () => {
  it('exits 0 when only the run without the principle failed its assertions', () => {
    // ARRANGE
    const failedWithout = `| ${WITHOUT} | ${RECORD} | (all graders) | 0/3 |`;

    // ACT
    const { run, report } = differing;

    // ASSERT
    expect(report).toContain(failedWithout);
    expect(run.code, output(differing)).toBe(1 - RUN_FAILED);
  });

  it('sets both sides of each compared case beside each other and says what they show', () => {
    // ARRANGE
    const differs = `| ${RECORD} | 3/3 passed | 0/3 passed | passes with principle-shift-left, not without it |`;
    const same = `| ${JUDGED} | 3/3 passed | 3/3 passed | no difference shown |`;

    // ACT
    const lines = [summaryOf(differing, RECORD), summaryOf(differing, JUDGED)];

    // ASSERT
    expect(lines).toEqual([differs, same]);
  });

  it('says in each run of both sides whether the principle was loaded', () => {
    // ARRANGE
    const loaded = eachRun(RECORD, WITH, [
      ['pass', 'yes'],
      ['pass', 'no'],
      ['pass', 'yes'],
    ]);
    const without = eachRun(RECORD, WITHOUT, thrice('fail', 'no'));

    // ACT
    const lines = [runsOf(differing, RECORD, WITH), runsOf(differing, RECORD, WITHOUT)];

    // ASSERT
    expect(lines.map(inAnyOrder)).toEqual([loaded, without].map(inAnyOrder));
  });

  it('runs a case marked to skip the baseline with the principle alone, and does not compare it', () => {
    // ARRANGE
    const runs = 3;

    // ACT
    const [ran, ranWithout] = [runsOf(differing, NEEDS, WITH), runsOf(differing, NEEDS, WITHOUT)];

    // ASSERT
    expect(ran).toHaveLength(runs);
    expect(ranWithout).toEqual([]);
    expect(comparisonOf(differing.report)).not.toContain(`| ${NEEDS} | 3/3 passed`);
  });

  it('reads "no difference shown" for a case that passes both ways, and keeps the comparison on --regrade', async () => {
    // ARRANGE
    const same = `| ${RECORD} | 3/3 passed | 3/3 passed | no difference shown |`;

    // ACT
    const first = await seen([], { STUB_NAMED_WITHOUT: 'yes' });
    const again = await seen(['--regrade']);

    // ASSERT
    expect(first.run.code, output(first)).toBe(0);
    expect(summaryOf(first, RECORD)).toBe(same);
    expect(summaryOf(again, RECORD)).toBe(same);
  });

  it('exits 0 when the judge rejects only the runs without the principle', async () => {
    // ARRANGE
    const differs = `| ${JUDGED} | 3/3 passed | 0/3 passed | passes with principle-shift-left, not without it |`;

    // ACT
    const rejected = await seen([], { STUB_JUDGE_REJECTS_WITHOUT: '1' });

    // ASSERT
    expect(summaryOf(rejected, JUDGED)).toBe(differs);
    expect(rejected.run.code, output(rejected)).toBe(0);
  });

  it('adds that the principle was never loaded to a difference no run loaded it in', async () => {
    // ARRANGE
    const differs = `| ${RECORD} | 3/3 passed | 0/3 passed | passes with principle-shift-left, not without it; principle-shift-left was never loaded, so at most its description can have had an effect |`;

    // ACT
    const unloaded = await seen([], { STUB_SKIP_LOAD_RUN: 'all' });

    // ASSERT
    expect(summaryOf(unloaded, RECORD)).toBe(differs);
    expect(runsOf(unloaded, RECORD, WITH)).toEqual(eachRun(RECORD, WITH, thrice('pass', 'no')));
  });

  it('says nothing about loading when the sides show no difference, although no run loaded the principle', async () => {
    // ARRANGE
    const same = `| ${RECORD} | 3/3 passed | 3/3 passed | no difference shown |`;

    // ACT
    const unloaded = await seen([], { STUB_SKIP_LOAD_RUN: 'all', STUB_NAMED_WITHOUT: 'yes' });

    // ASSERT
    expect(summaryOf(unloaded, RECORD)).toBe(same);
  });
});

describe('failure cases', () => {
  it('fails the run on a failure of the side with the principle', async () => {
    // ARRANGE
    const both = `| ${RECORD} | 0/3 passed | 0/3 passed | fails with and without principle-shift-left |`;

    // ACT
    const failed = await seen([], { STUB_NAMED_WITH: 'no' });

    // ASSERT
    expect(summaryOf(failed, RECORD)).toBe(both);
    expect(failed.run.code, output(failed)).toBe(RUN_FAILED);
  });

  it('fails the run when an agent run without the principle errored, and claims no comparison for that case', async () => {
    // ARRANGE
    const unknown = `| ${RECORD} | 3/3 passed | 0/3 passed | no comparison: a run errored |`;

    // ACT
    const errored = await seen([], { STUB_AGENT_BREAKS_RUN: '2' });

    // ASSERT
    expect(summaryOf(errored, RECORD)).toBe(unknown);
    expect(runsOf(errored, RECORD, WITHOUT).filter((line) => line.includes('| error |'))).toHaveLength(1);
    expect(errored.run.code, output(errored)).toBe(RUN_FAILED);
  });

  it('fails the run when the judge of a run without the principle errored', async () => {
    // ARRANGE
    const unknown = `| ${JUDGED} | 3/3 passed | 0/3 passed | no comparison: a run errored |`;

    // ACT
    const errored = await seen([], { STUB_JUDGE_BREAKS: '1' });

    // ASSERT
    expect(summaryOf(errored, JUDGED)).toBe(unknown);
    expect(errored.run.code, output(errored)).toBe(RUN_FAILED);
  });

  it('fails the run when a code grader threw on a run without the principle, and claims no comparison', async () => {
    // ARRANGE
    const cases = path.join(suiteFolder, 'cases/load/load.json');
    const grader = path.join(suiteFolder, 'graders/code/breaks/grade.mjs');
    write(grader, THROWING_GRADER);
    const assert = { type: 'javascript', value: 'file://graders/code/breaks/grade.mjs' };
    write(cases, JSON.stringify([probeCase('PRB04', 'broken', { assert })]));
    const unknown = `| ${BROKEN} | 3/3 passed | 0/3 passed | no comparison: a run errored |`;

    // ACT
    const errored = await seen();
    write(cases, JSON.stringify(CASES));

    // ASSERT
    expect(summaryOf(errored, BROKEN)).toBe(unknown);
    expect(errored.run.code, output(errored)).toBe(RUN_FAILED);
  });

  it('fails the run when promptfoo exits for another reason than a failed row', async () => {
    // ARRANGE
    const crashed = { STUB_PROMPTFOO_EXIT: '1' };

    // ACT
    const run = await evaluate([], crashed);

    // ASSERT
    expect(run.code).toBe(RUN_FAILED);
  });

  it.each([
    ['copilot-typo', baseline('copilot-typo'), "baselineFor 'copilot-typo' names no provider"],
    [
      'a baseline',
      baseline(WITH) + baseline(WITHOUT, 'second-baseline'),
      `baselineFor '${WITHOUT}' names a provider that is a baseline itself`,
    ],
  ])('refuses a baselineFor that names %s, before any agent runs', async (_name, baselines, refusal) => {
    // ARRANGE
    write(configFile, config(provider(WITH, ''), baselines));

    // ACT
    const run = await evaluate();
    write(configFile, COMPARING);

    // ASSERT
    expect(run.code).toBe(RUN_FAILED);
    expect(run.stderr).toContain(refusal);
    expect(readdirSync(state)).toEqual([]);
  });
});

describe('edge cases', () => {
  it.each([
    [`^${WITH}$`, { absent: WITHOUT, present: WITH, code: 0 }],
    [WITHOUT, { absent: WITH, present: WITHOUT, code: RUN_FAILED }],
  ])(
    'claims no comparison and forgives no failure when --filter-providers %s leaves one side',
    async (filter, side) => {
      // ARRANGE
      const statement = `No comparison: \`${side.absent}\` has no rows in this run, so nothing is claimed about the difference.`;

      // ACT
      const oneSide = await seen(['--filter-providers', filter, '--filter-metadata', 'id=PRB01']);

      // ASSERT
      expect(comparisonOf(oneSide.report)).toContain(statement);
      expect(oneSide.report).not.toContain('What it shows');
      expect(runsOf(oneSide, RECORD, side.present)).toHaveLength(3);
      expect(oneSide.run.code, output(oneSide)).toBe(side.code);
    },
  );

  it('keeps the report of a suite without a baseline free of any comparison', async () => {
    // ARRANGE
    write(configFile, config(provider(WITH, '')));

    // ACT
    const alone = await seen(['--filter-metadata', 'id=PRB01']);
    write(configFile, COMPARING);

    // ASSERT
    expect(alone.run.code, output(alone)).toBe(0);
    expect(alone.report).not.toContain(COMPARISON_HEADING);
  });
});
