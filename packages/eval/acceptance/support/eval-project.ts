import { existsSync, mkdirSync, readdirSync, readFileSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import {
  git,
  REPOSITORY,
  temporaryFolder,
  writeFiles,
  type Outcome,
} from '../../../../tooling/suites/acceptance/support/hancrafted.ts';
import { programFolder, runOffline, startedDecoys, writeProgram, type AgentChoice } from './offline-run.ts';

export const SKILL = 'greeter';
export const SUITE = SKILL;
export const SKILL_FILE = `skills/${SKILL}/SKILL.md`;
export const FAKE_AGENT = { label: 'fake', config: { agent: 'fake' } };
export const CLAUDE_AGENT = { label: 'claude', config: { agent: 'claude', skill: SKILL } };
export const COPILOT_AGENT = { label: 'copilot', config: { agent: 'copilot', skill: SKILL } };

const PROVIDER_ID = 'hancrafted:provider';
const JUDGE_ID = 'hancrafted:judge';
const REAL_PROMPTFOO = join(REPOSITORY, 'node_modules/.bin/promptfoo');
const TRACING = {
  enabled: true,
  failOnReceiverStartFailure: true,
  otlp: { http: { enabled: true, host: '127.0.0.1' } },
};

export interface Case {
  readonly id: string;
  readonly title: string;
  readonly message?: string;
  readonly vars?: Readonly<Record<string, string>>;
  readonly assert: readonly Readonly<Record<string, unknown>>[];
}

interface Provider {
  readonly label: string;
  readonly config: Readonly<Record<string, unknown>>;
}

export interface SuiteDescription {
  readonly cases: readonly Case[];
  readonly providers?: readonly Provider[];
  readonly judge?: Readonly<Record<string, unknown>>;
  readonly repeat?: number;
  readonly files?: Readonly<Record<string, string>>;
}

export interface Row {
  readonly success: boolean;
  readonly error?: string | null;
  readonly testCase: { readonly metadata: { readonly id: string } };
  readonly response?: { readonly output?: string; readonly metadata?: Readonly<Record<string, unknown>> };
  readonly gradingResult?: { readonly componentResults: readonly { readonly reason: string }[] };
}

export interface StoredRun {
  readonly name: string;
  readonly report: string;
  readonly rows: readonly Row[];
  readonly traces: string;
}

export interface RunOptions {
  readonly agents?: AgentChoice;
  readonly cwd?: string;
}

export interface EvalProject {
  readonly folder: string;
  readonly suiteFolder: string;
  readonly programs: string;
  runEval(args?: readonly string[], options?: RunOptions): Outcome;
  runEvalCommand(args: readonly string[], options?: RunOptions): Outcome;
  runNames(): string[];
  latestRun(): StoredRun;
  startedRealAgents(): string[];
}

export const everythingPrinted = ({ stdout, stderr }: Outcome): string => `${stdout}${stderr}`;

export interface ReportedResult {
  readonly agent: string;
  readonly title: string;
  readonly grader: string;
  readonly passed: string;
  readonly atLeastOnce: string;
  readonly always: string;
}

export function reportedResults(text: string): ReportedResult[] {
  const tableRows = text.split('\n').filter((line) => /^\|.*\d+\/\d+/.test(line));
  return tableRows.map((line) => {
    const [agent = '', description = '', grader = '', passed = '', , atLeastOnce = '', always = ''] = line
      .split('|')
      .slice(1)
      .map((cell) => cell.trim());
    return { agent, title: description.replace(/^\S+ · /, ''), grader, passed, atLeastOnce, always };
  });
}

export const outputsOf = ({ rows }: StoredRun): (string | undefined)[] => rows.map(({ response }) => response?.output);

const testObject = ({ id, title, message = 'good morning', vars = {}, assert }: Case) => ({
  description: `${id} · ${title}`,
  vars: { message, ...vars },
  assert,
  metadata: { id, suite: SUITE, why: title },
});

function configText({ providers = [FAKE_AGENT], judge, repeat }: SuiteDescription): string {
  return JSON.stringify({
    description: SUITE,
    providers: providers.map((provider) => ({ id: PROVIDER_ID, ...provider })),
    prompts: ['{{message}}'],
    ...(judge === undefined ? {} : { defaultTest: { options: { provider: { id: JUDGE_ID, config: judge } } } }),
    ...(repeat === undefined ? {} : { evaluateOptions: { repeat } }),
    tracing: TRACING,
    tests: 'file://cases/*/*.json',
  });
}

function writeSuite(suiteFolder: string, suite: SuiteDescription): void {
  writeFiles(suiteFolder, {
    'promptfooconfig.yaml': configText(suite),
    [`cases/${SUITE}/${SUITE}.json`]: JSON.stringify(suite.cases.map(testObject)),
    ...suite.files,
  });
}

function installPromptfoo(folder: string, script: string | undefined): void {
  const target = join(folder, 'node_modules/.bin/promptfoo');
  if (script !== undefined) {
    writeProgram(target, script);
    return;
  }
  mkdirSync(join(folder, 'node_modules/.bin'), { recursive: true });
  symlinkSync(REAL_PROMPTFOO, target);
}

function storedRun(folder: string, name: string): StoredRun {
  const read = (file: string): string => readFileSync(join(folder, name, file), 'utf8');
  return {
    name,
    report: read('report.md'),
    rows: JSON.parse(read('promptfoo.json')).results.results,
    traces: read('traces.json'),
  };
}

export function commitSkill(folder: string, text: string, skill: string = SKILL): string {
  writeFiles(folder, { [`skills/${skill}/SKILL.md`]: `${text}\n` });
  git(folder, 'add', 'skills');
  git(folder, 'commit', '--quiet', '--message', text);
  return git(folder, 'rev-parse', 'HEAD');
}

interface Installation {
  readonly promptfoo?: string | false;
}

export const promptfooOfVersion = (version: string): string =>
  `#!/bin/sh\n[ "$1" = "--version" ] && echo ${version} && exit 0\nexec "${REAL_PROMPTFOO}" "$@"\n`;

export function evalProject(suite: SuiteDescription, { promptfoo }: Installation = {}): EvalProject {
  const folder = temporaryFolder();
  const suiteFolder = join(folder, 'evals/skills', SUITE);
  const results = join(suiteFolder, 'results');
  const programs = programFolder();
  git(folder, 'init', '--quiet');
  commitSkill(folder, 'first edition');
  writeSuite(suiteFolder, suite);
  if (promptfoo !== false) installPromptfoo(folder, promptfoo);
  const runNames = (): string[] => (existsSync(results) ? readdirSync(results).toSorted() : []);
  const runEvalCommand: EvalProject['runEvalCommand'] = (args, { agents, cwd = folder } = {}) =>
    runOffline({ args, cwd, programs, ...(agents === undefined ? {} : { agents }) });
  return {
    folder,
    suiteFolder,
    programs,
    runEvalCommand,
    runEval: (args = [], options) => runEvalCommand([SUITE, ...args], options),
    runNames,
    latestRun: () => storedRun(results, runNames().at(-1) ?? 'no run'),
    startedRealAgents: () => startedDecoys(programs),
  };
}
