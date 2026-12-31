import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { hostAgentHarness } from '@hancrafted/host';
import { memoryPorts } from '@hancrafted/host/testing';
import type {
  AbsolutePath,
  AgentHarness,
  AgentLaunchSettings,
  AgentName,
  AgentQuestion,
  AgentTask,
  Fs,
  ProcessRequest,
  ProcessResult,
} from '@hancrafted/kernel';
import { parse, stringify } from 'yaml';
import { type Block, refuseStrayFolders } from '../../../../tooling/acceptance/cases.ts';
import { REPOSITORY } from '../../../../tooling/acceptance/hancrafted.ts';
import { withOpenText } from '../../../../tooling/acceptance/open-text.ts';
import { KEYCHAIN, SANDBOX, TOKEN } from './isolated-agents.ts';
import { ORDINARY_SHELL } from './shell.ts';

interface CaseFile {
  readonly title: string;
  readonly run?: Omit<AgentTask, 'place'>;
  readonly ask?: AgentQuestion;
  readonly traits?: AgentName;
  readonly settings?: AgentLaunchSettings;
  readonly files?: readonly string[];
  readonly ends?: Partial<ProcessResult>;
}

export interface AgentCase extends CaseFile {
  readonly stdout: string;
  readonly stderr: string;
  readonly expected: string;
}

interface Keys {
  readonly [key: string]: true | Keys;
}

const CASES = join(REPOSITORY, 'packages/host/acceptance/cases');
const CALLS = ['run', 'ask', 'traits'];

const QUESTION: Keys = { agent: true, message: true, model: true, environment: true };
const TASK: Keys = {
  ...QUESTION,
  skill: true,
  effort: true,
  contextWindow: true,
  timeoutMilliseconds: true,
  trace: { traceparent: true, receiverPort: true, runId: true, content: true },
};
const SETTINGS: Keys = {
  realCliRemedy: true,
  binaries: { claude: true, copilot: true, antigravity: true, codex: true, fake: true },
};

const READS = {
  'agent-start': { keys: { run: TASK, settings: SETTINGS, files: true }, texts: [] },
  'isolated-start': { keys: { run: TASK }, texts: [] },
  'judge-start': { keys: { ask: QUESTION, settings: SETTINGS }, texts: [] },
  'agent-answer': {
    keys: { run: TASK, ask: QUESTION, ends: { code: true, timedOut: true } },
    texts: ['agent-stdout.txt', 'agent-stderr.txt'],
  },
  'agent-traits': { keys: { traits: true, settings: SETTINGS }, texts: [] },
} satisfies Readonly<Record<string, { readonly keys: Keys; readonly texts: readonly string[] }>>;

export type Group = keyof typeof READS;

const PROJECT = '/work' as AbsolutePath;
const COMMIT = { kind: 'isolated', repository: '/repository' as AbsolutePath, commit: 'HEAD' } as const;
const ASSETS = { 'packages/host/assets/fake-cli.sh': 'exit 0' };

const OUTER = {
  GIT_DIR: '/outer/.git',
  GIT_AUTHOR_NAME: 'outer',
  CLAUDECODE: '1',
  CLAUDE_CODE_ENABLE_TELEMETRY: '1',
  TRACEPARENT: '00-outer-01',
  OTEL_EXPORTER_OTLP_ENDPOINT: 'https://outer.invalid',
  OTEL_EXPORTER_OTLP_HEADERS: 'authorization=outer',
};

const shown = (value: unknown): string =>
  stringify(value, { defaultStringType: 'QUOTE_DOUBLE', defaultKeyType: 'PLAIN', lineWidth: 0, sortMapEntries: true });

function unknownIn(value: object, known: Keys, above = ''): string[] {
  return Object.entries(value).flatMap(([key, below]: [string, unknown]) => {
    const keys = Object.hasOwn(known, key) ? known[key] : undefined;
    if (keys === undefined) return [`the unknown key ${above}${key}`];
    return keys === true || typeof below !== 'object' || below === null
      ? []
      : unknownIn(below, keys, `${above}${key}.`);
  });
}

function caseIn(folder: string, group: Group): AgentCase {
  const { keys, texts } = READS[group];
  const textOf = (name: string): string =>
    existsSync(join(folder, name)) ? readFileSync(join(folder, name), 'utf8') : '';
  const file = parse(textOf('case.yaml')) as CaseFile;
  const files = ['case.yaml', 'expected.yaml', ...texts];
  const problems = [
    ...unknownIn(file, { title: true, ...keys }),
    ...readdirSync(folder).flatMap((name) => (files.includes(name) ? [] : [`the file ${name}, which nothing reads`])),
    ...(file.title === undefined ? ['no title'] : []),
    ...(CALLS.filter((call) => call in file).length === 1 ? [] : [`not exactly one of ${CALLS.join()}`]),
  ];
  if (problems.length > 0) throw new Error(`${folder} has ${problems.join('; ')}`);
  return {
    ...file,
    stdout: textOf('agent-stdout.txt'),
    stderr: textOf('agent-stderr.txt'),
    expected: shown(parse(textOf('expected.yaml'))),
  };
}

export function agentCases(group: Group, block: Block): AgentCase[] {
  refuseStrayFolders(CASES);
  const root = join(CASES, group, block);
  return readdirSync(root).map((name) => {
    const agentCase = caseIn(join(root, name), group);
    return { ...agentCase, title: `${name}: ${agentCase.title}` };
  });
}

function filesBelow(fs: Fs, folder: AbsolutePath): [string, string][] {
  return (fs.list(folder) ?? []).flatMap(({ name }) => {
    const path = `${folder}/${name}` as AbsolutePath;
    if (fs.kindOf(path, true) === 'directory') {
      return filesBelow(fs, path).map(([below, text]): [string, string] => [`${name}/${below}`, text]);
    }
    const read = fs.read(path);
    return [[name, read.kind === 'text' ? read.text : read.kind]];
  });
}

const inTheProject = { kind: 'folder', root: PROJECT } as const;

const call = (harness: AgentHarness, { run, ask }: AgentCase, place: AgentTask['place'] = inTheProject) =>
  ask === undefined ? harness.run({ ...run, place } as AgentTask) : harness.ask(ask);

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

function whereabouts(fs: Fs, folder: AbsolutePath): string {
  if (folder === PROJECT) return folder;
  return `a temporary folder, ${fs.kindOf(folder, false) === undefined ? 'removed' : 'still there'} afterwards`;
}

const SHELL = { ...ORDINARY_SHELL, ...OUTER };

const environmentOf = ({ environment }: ProcessRequest) => ({
  'environment beyond the shell': Object.fromEntries(
    Object.entries(environment).filter(([name, value]) => name === 'PATH' || value !== ORDINARY_SHELL[name]),
  ),
  'missing from the shell': Object.keys(SHELL)
    .filter((name) => environment[name] === undefined)
    .sort(),
});

const argumentsOf = ({ command, args }: ProcessRequest): readonly string[] =>
  command === SANDBOX ? args.with(1, '(the rules of the sandbox)') : args;

const startShown = (request: ProcessRequest) => ({
  command: request.command,
  arguments: argumentsOf(request),
  'time limit in seconds': (request.timeoutMilliseconds ?? Number.NaN) / 1_000,
  ...environmentOf(request),
});

const answered = (stdout = ''): ProcessResult => ({ code: 0, stdout, stderr: '', milliseconds: 0 });

async function startsOf(agentCase: AgentCase, place?: AgentTask['place']): Promise<string> {
  const { settings, files = [], expected } = agentCase;
  const starts: ProcessRequest[] = [];
  const found: Record<string, string>[] = [];
  const isAgent = ({ command }: ProcessRequest): boolean => place === undefined || command === SANDBOX;
  const ports = memoryPorts({
    variables: SHELL,
    assets: ASSETS,
    files: Object.fromEntries(files.map((path) => [`${PROJECT}/${path}`, ''])),
    respond: (request) => {
      if (!isAgent(request)) return answered(request.command === KEYCHAIN ? TOKEN : 'abc');
      starts.push(request);
      found.push(Object.fromEntries(filesBelow(ports.fs, request.cwd)));
      return answered();
    },
  });
  const refusal = await call(hostAgentHarness(ports, settings), agentCase, place).then(
    () => [],
    (error: unknown) => [{ error: messageOf(error) }],
  );
  const described = starts.map((request, index) => ({
    ...startShown(request),
    folder: whereabouts(ports.fs, request.cwd),
    'files in the folder': found[index],
  }));
  const [only, ...others] = [...described, ...refusal];
  return withOpenText(shown(others.length === 0 ? only : [only, ...others]), expected);
}

export const startOf = (agentCase: AgentCase): Promise<string> => startsOf(agentCase);

export const isolatedStartOf = (agentCase: AgentCase): Promise<string> => startsOf(agentCase, COMMIT);

export async function agentAnswerOf(agentCase: AgentCase): Promise<string> {
  const { stdout, stderr, ends } = agentCase;
  const ports = memoryPorts({
    variables: ORDINARY_SHELL,
    respond: () => ({ ...answered(stdout), ...ends, stderr }),
  });
  const answer = await call(hostAgentHarness(ports), agentCase);
  const fields = ['output', 'stderr', 'exitCode', 'timedOut', 'toolCalls'];
  return shown(Object.fromEntries(Object.entries(answer).filter(([field]) => fields.includes(field))));
}

export function traitsOf({ traits = 'fake', settings }: AgentCase): string {
  return shown(hostAgentHarness(memoryPorts(), settings).traits(traits));
}
