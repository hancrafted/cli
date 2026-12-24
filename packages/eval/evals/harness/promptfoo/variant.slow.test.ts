import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
const SUITE_CONFIG = path.join(repoRoot, 'evals/skills', suite, 'promptfooconfig.yaml');

const root = mkdtempSync(path.join(tmpdir(), 'variant-'));
const project = path.join(root, 'project');
const stubs = path.join(root, 'stubs');
const state = path.join(root, 'state');
const suiteFolder = path.join(project, 'evals/skills', suite);
const results = path.join(suiteFolder, 'results');
const VERDICT = '{"pass":true,"score":1,"reason":"stand-in"}';

const RECORD = `record="$STUB_STATE/$(basename "$0")-$$-$RANDOM"
printf '%s\\0' "$@" >"$record"`;

const COPILOT = `#!/usr/bin/env bash
${RECORD}
if [[ " $* " == *" --available-tools= "* ]]; then cat >/dev/null; printf '%s\\n' '${VERDICT}'; exit 0; fi
printf '{"type":"assistant.message","data":{"content":"from copilot"}}\\n'
`;

const CLAUDE = `#!/usr/bin/env bash
${RECORD}
if [[ " $* " != *" stream-json "* ]]; then printf '%s\\n' '${VERDICT}'; exit 0; fi
printf '{"type":"assistant","message":{"content":[{"type":"text","text":"from claude"}]}}\\n'
printf '{"type":"result","subtype":"success","result":"from claude"}\\n'
`;

const PROMPTFOO = `#!/usr/bin/env bash
for ((i = 1; i <= $#; i++)); do
  if [[ \${!i} == --config ]]; then next=$((i + 1)); cp "\${!next}" "$STUB_STATE/config-seen.yaml"; fi
done
exec "${realPromptfoo}" "$@"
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
  write(path.join(stubs, 'claude'), CLAUDE, 0o755);
  write(path.join(project, 'node_modules/.bin/promptfoo'), PROMPTFOO, 0o755);
  write(path.join(suiteFolder, 'promptfooconfig.yaml'), readFileSync(SUITE_CONFIG, 'utf8'));
  const judged = {
    description: 'PRB01 · judged',
    vars: { message: 'judged' },
    assert: [{ type: 'llm-rubric', value: 'The reply is fine.' }],
    metadata: { id: 'PRB01', suite: 'load', why: 'Probes which CLI runs and judges.' },
  };
  write(path.join(suiteFolder, 'cases/load/load.json'), JSON.stringify([judged]));
  for (const args of [
    ['init', '-q'],
    ['add', 'skills'],
    ['commit', '-q', '-m', 'principles'],
  ]) {
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: project });
  }
}

interface Call {
  readonly cli: string;
  readonly role: 'agent' | 'judge';
  readonly model: string | undefined;
  readonly effort: string | undefined;
}

interface Run {
  readonly outcome: ProcessResult;
  readonly calls: readonly Call[];
  readonly report: string;
  readonly config: string;
}

const valueOf = (args: readonly string[], flag: string): string | undefined =>
  args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined;

function callOf(file: string): Call {
  const args = readFileSync(path.join(state, file), 'utf8').split('\0');
  const judge = args.includes('--available-tools=') || args.includes('text');
  return {
    cli: file.split('-')[0] ?? '',
    role: judge ? 'judge' : 'agent',
    model: valueOf(args, '--model'),
    effort: valueOf(args, '--effort') ?? valueOf(args, '--reasoning-effort'),
  };
}

const distinct = (calls: readonly Call[]): Call[] =>
  [...new Map(calls.map((call) => [JSON.stringify(call), call])).values()].sort((a, b) => a.role.localeCompare(b.role));

const latestReport = (): string => {
  const latest = readdirSync(results).sort().at(-1) ?? '';
  return readFileSync(path.join(results, latest, 'report.md'), 'utf8');
};

async function evaluate(args: string[], extra: Record<string, string> = {}): Promise<Run> {
  rmSync(state, { recursive: true, force: true });
  mkdirSync(state);
  const variables = {
    PATH: `${stubs}:${path.dirname(process.execPath)}:/usr/bin:/bin`,
    HOME: root,
    TMPDIR: tmpdir(),
    EVALS_COPILOT_BIN: path.join(stubs, 'copilot'),
    EVALS_CLAUDE_BIN: path.join(stubs, 'claude'),
    STUB_STATE: state,
    ...extra,
  };
  const outcome = await hancrafted(['eval', suite, '--repo', project, ...args], { cwd: repoRoot, variables });
  const files = readdirSync(state);
  const calls = files.filter((file) => /^(?:claude|copilot)-/.test(file)).map(callOf);
  const config = files.includes('config-seen.yaml') ? readFileSync(path.join(state, 'config-seen.yaml'), 'utf8') : '';
  return { outcome, calls, report: outcome.code === 0 ? latestReport() : '', config };
}

const output = ({ outcome }: Run): string => outcome.stdout + outcome.stderr;

const COPILOT_CALLS: Call[] = [
  { cli: 'copilot', role: 'agent', model: 'claude-sonnet-5.5', effort: 'medium' },
  { cli: 'copilot', role: 'judge', model: 'claude-opus-5.5', effort: undefined },
];
const CLAUDE_CALLS: Call[] = [
  { cli: 'claude', role: 'agent', model: 'claude-sonnet-5-6', effort: 'medium' },
  { cli: 'claude', role: 'judge', model: 'claude-opus-5-6', effort: undefined },
];
const COPILOT_HEADER = [
  'Agent: `copilot`, model `claude-sonnet-5.5`, effort `medium`',
  'Judge: `copilot`, model `claude-opus-5.5`',
];
const CLAUDE_HEADER = [
  'Agent: `claude`, model `claude-sonnet-5-6`, effort `medium`',
  'Judge: `claude`, model `claude-opus-5-6`',
];
const headerOf = ({ report }: Run): string[] => report.split('\n').filter((line) => /^(?:Agent|Judge):/.test(line));
const SIDES = ['with-shift-left', 'without-shift-left'];
const sidesOf = ({ report }: Run): string[] =>
  SIDES.filter((label) => report.includes(`| ${label} | PRB01 · judged | (all graders) | 3/3 |`));

let plain: Run;
let onClaude: Run;
let regraded: Run;

beforeAll(async () => {
  makeProject();
  plain = await evaluate([]);
  onClaude = await evaluate(['--variant', 'claude']);
  regraded = await evaluate(['--regrade']);
}, SETUP_TIMEOUT_MILLISECONDS);

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('success cases', () => {
  it('runs the plain command on Copilot alone and never starts Claude Code', () => {
    // ARRANGE
    const agentAndJudgeRuns = 12;

    // ACT
    const { calls } = plain;

    // ASSERT
    expect(plain.outcome.code, output(plain)).toBe(0);
    expect(calls).toHaveLength(agentAndJudgeRuns);
    expect(distinct(calls)).toEqual(COPILOT_CALLS);
    expect(headerOf(plain)).toEqual(COPILOT_HEADER);
  });

  it('runs the same cases and sides on Claude Code alone under --variant claude', () => {
    // ARRANGE
    const agentAndJudgeRuns = 12;

    // ACT
    const { calls } = onClaude;

    // ASSERT
    expect(onClaude.outcome.code, output(onClaude)).toBe(0);
    expect(calls).toHaveLength(agentAndJudgeRuns);
    expect(distinct(calls)).toEqual(CLAUDE_CALLS);
    expect(headerOf(onClaude)).toEqual(CLAUDE_HEADER);
    expect([sidesOf(plain), sidesOf(onClaude)]).toEqual([SIDES, SIDES]);
  });

  it('regrades a variant run under that variant, with its judge and no agent', () => {
    // ARRANGE
    const judge = CLAUDE_CALLS.slice(1);

    // ACT
    const { calls } = regraded;

    // ASSERT
    expect(regraded.outcome.code, output(regraded)).toBe(0);
    expect(distinct(calls)).toEqual(judge);
    expect(headerOf(regraded)).toEqual(CLAUDE_HEADER);
  });

  it('keeps the variants out of the config that promptfoo reads', () => {
    // ARRANGE
    const key = /^variants:/m;

    // ACT
    const configs = [plain.config, onClaude.config];

    // ASSERT
    expect(configs.map((config) => config.includes('with-shift-left'))).toEqual([true, true]);
    expect(configs.filter((config) => key.test(config))).toEqual([]);
  });
});

describe('failure cases', () => {
  it.each([
    [['--variant', 'codex'], 1, '--variant codex: the config declares claude under variants'],
    [['--regrade', '--variant', 'claude'], 2, '--variant has no effect with --regrade'],
  ])('refuses %s before any CLI starts', async (args, code, refusal) => {
    // ARRANGE
    const none: Call[] = [];

    // ACT
    const refused = await evaluate(args);

    // ASSERT
    expect(refused.outcome.code).toBe(code);
    expect(refused.outcome.stderr).toContain(refusal);
    expect(refused.calls).toEqual(none);
  });
});

describe('edge cases', () => {
  it('asks for EVALS_LIVE for Claude Code under the variant, although the plain command runs without it', async () => {
    // ARRANGE
    const noClaudeStandIn = { EVALS_CLAUDE_BIN: '' };

    // ACT
    const refused = await evaluate(['--variant', 'claude'], noClaudeStandIn);

    // ASSERT
    expect(refused.outcome.code).toBe(1);
    expect(refused.outcome.stderr).toContain('real claude CLI');
    expect(refused.calls).toEqual([]);
  });

  it('judges on the CLI that EVALS_JUDGE_AGENT names, and reports it, when the suite names no judge agent', async () => {
    // ARRANGE
    const configFile = path.join(suiteFolder, 'promptfooconfig.yaml');
    const named = readFileSync(configFile, 'utf8');
    const unnamed = named.replace(/(id: hancrafted:judge\n\s+config:\n)\s+agent: copilot\n/, '$1');
    writeFileSync(configFile, unnamed);

    // ACT
    const chosen = await evaluate([], { EVALS_JUDGE_AGENT: 'copilot' });
    const byDefault = await evaluate([]);
    writeFileSync(configFile, named);

    // ASSERT
    expect(unnamed).not.toBe(named);
    expect(distinct(chosen.calls)).toEqual(COPILOT_CALLS);
    expect(headerOf(chosen)).toEqual(COPILOT_HEADER);
    expect(distinct(byDefault.calls).at(-1)).toMatchObject({ cli: 'claude', role: 'judge' });
  });
});
