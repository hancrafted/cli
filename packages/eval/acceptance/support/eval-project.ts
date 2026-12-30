import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, symlinkSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import {
  git,
  REPOSITORY,
  runHancrafted,
  temporaryFolder,
  writeFiles,
  type Outcome,
  type Variables,
} from '../../../../tooling/suites/acceptance/support/hancrafted.ts';

export const SKILL = 'greeter';
export const SUITE = SKILL;
export const SKILL_FILE = `skills/${SKILL}/SKILL.md`;
export const FAKE_AGENT = { label: 'fake', config: { agent: 'fake' } };
export const CLAUDE_AGENT = { label: 'claude', config: { agent: 'claude', skill: SKILL } };
export const COPILOT_AGENT = { label: 'copilot', config: { agent: 'copilot', skill: SKILL } };

const COMMAND = 'eval';
const PROVIDER_ID = 'hancrafted:provider';
const JUDGE_ID = 'hancrafted:judge';
const REAL_AGENTS = ['claude', 'copilot', 'codex', 'agy'];
const REAL_PROMPTFOO = join(REPOSITORY, 'node_modules/.bin/promptfoo');
const DECOY = '#!/bin/bash\necho "$0" >> "$0.started"\nexit 1\n';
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
  readonly response?: {
    readonly output?: string;
    readonly metadata?: Readonly<Record<string, unknown>>;
  };
}

interface Span {
  readonly name: string;
  readonly attributes: Readonly<Record<string, unknown>>;
}

export interface StoredRun {
  readonly name: string;
  readonly report: string;
  readonly rows: readonly Row[];
  readonly spans: readonly Span[];
}

export interface EvalProject {
  readonly folder: string;
  readonly suiteFolder: string;
  runEval(args?: readonly string[], env?: Variables, cwd?: string): Outcome;
  runEvalCommand(args: readonly string[], env?: Variables, cwd?: string): Outcome;
  runNames(): string[];
  latestRun(): StoredRun;
  startedRealAgents(): string[];
}

export const everythingPrinted = ({ stdout, stderr }: Outcome): string => `${stdout}${stderr}`;

export const linesOfCase = (report: string, title: string): string[] =>
  report.split('\n').filter((line) => line.includes(title));

export const outputsOf = ({ rows }: StoredRun): (string | undefined)[] => rows.map(({ response }) => response?.output);

export const codeGrader = (name: string): Readonly<Record<string, unknown>> => ({
  type: 'javascript',
  value: `file://graders/code/${name}/grade.ts`,
});

export const graderFile = (name: string, body: string): Readonly<Record<string, string>> => ({
  [`graders/code/${name}/grade.ts`]: `export default (output, context) => {\n${body}\n};\n`,
});

function writeProgram(path: string, script: string): string {
  writeFiles('/', { [path]: script });
  chmodSync(path, 0o755);
  return path;
}

export const standInProgram = (body: string): string =>
  writeProgram(join(temporaryFolder(), 'stand-in.sh'), `#!/bin/bash\n${body}\n`);

const streamLine = (event: Readonly<Record<string, unknown>>): string => `printf '%s\\n' '${JSON.stringify(event)}'`;

export const claudeReply = (text: string): string => streamLine({ type: 'result', is_error: false, result: text });

export const claudeToolCall = (name: string, input: Readonly<Record<string, string>>): string =>
  streamLine({ type: 'assistant', message: { content: [{ type: 'tool_use', id: 't1', name, input }] } });

export const judgeVerdict = (pass: boolean, reason: string): string =>
  `printf '%s' '${JSON.stringify({ pass, score: pass ? 1 : 0, reason })}'`;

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

function programFolder(): string {
  const folder = temporaryFolder();
  symlinkSync(process.execPath, join(folder, 'node'));
  for (const name of REAL_AGENTS) writeProgram(join(folder, name), DECOY);
  return folder;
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

const readJson = (path: string) => JSON.parse(readFileSync(path, 'utf8'));

function storedRun(results: string, name: string): StoredRun {
  const folder = join(results, name);
  return {
    name,
    report: readFileSync(join(folder, 'report.md'), 'utf8'),
    rows: readJson(join(folder, 'promptfoo.json')).results.results,
    spans: readJson(join(folder, 'traces.json')).spans,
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

const offlineEnvironment = (programs: string): Variables => ({
  PATH: [programs, '/usr/bin', '/bin'].join(delimiter),
  COPILOT_HOME: join(programs, 'copilot-home'),
  EVALS_LIVE: '',
  EVALS_CLAUDE_BIN: '',
  EVALS_COPILOT_BIN: '',
  EVALS_CODEX_BIN: '',
  EVALS_ANTIGRAVITY_BIN: '',
  EVALS_JUDGE_AGENT: 'claude',
});

export function evalProject(suite: SuiteDescription, { promptfoo }: Installation = {}): EvalProject {
  const folder = temporaryFolder();
  const suiteFolder = join(folder, 'evals/skills', SUITE);
  const results = join(suiteFolder, 'results');
  const programs = programFolder();
  git(folder, 'init', '--quiet');
  commitSkill(folder, 'first edition');
  writeSuite(suiteFolder, suite);
  if (promptfoo !== false) installPromptfoo(folder, promptfoo);
  const environment = offlineEnvironment(programs);
  const runNames = (): string[] => (existsSync(results) ? readdirSync(results).toSorted() : []);
  const runEvalCommand: EvalProject['runEvalCommand'] = (args, env = {}, cwd = folder) =>
    runHancrafted([COMMAND, ...args], { cwd, env: { ...environment, ...env } });
  return {
    folder,
    suiteFolder,
    runEvalCommand,
    runEval: (args = [], env, cwd) => runEvalCommand([SUITE, ...args], env, cwd),
    runNames,
    latestRun: () => storedRun(results, runNames().at(-1) ?? 'no run'),
    startedRealAgents: () => readdirSync(programs).filter((name) => name.endsWith('.started')),
  };
}
