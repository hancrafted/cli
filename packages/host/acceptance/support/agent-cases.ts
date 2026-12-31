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
  AgentReply,
  AgentTask,
  Fs,
  ProcessRequest,
  ProcessResult,
} from '@hancrafted/kernel';
import { parse, stringify } from 'yaml';
import { type Block, refuseStrayFolders } from '../../../../tooling/acceptance/cases.ts';
import { REPOSITORY } from '../../../../tooling/acceptance/hancrafted.ts';
import { withOpenText } from '../../../../tooling/acceptance/open-text.ts';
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

const CASES = join(REPOSITORY, 'packages/host/acceptance/cases');
const CALLS = ['run', 'ask', 'traits'];
const KEYS = ['title', ...CALLS, 'settings', 'files', 'ends'];
const ENTRIES = ['case.yaml', 'agent-stdout.txt', 'agent-stderr.txt', 'expected.yaml'];

const PROJECT = '/work' as AbsolutePath;
const ASSETS = { 'packages/host/assets/fake-cli.sh': 'exit 0' };

const OUTER = {
  GIT_DIR: '/outer/.git',
  GIT_AUTHOR_NAME: 'outer',
  CLAUDECODE: '1',
  TRACEPARENT: '00-outer-01',
  OTEL_EXPORTER_OTLP_ENDPOINT: 'https://outer.invalid',
  OTEL_EXPORTER_OTLP_HEADERS: 'authorization=outer',
};

const shown = (value: unknown): string =>
  stringify(value, { defaultStringType: 'QUOTE_DOUBLE', defaultKeyType: 'PLAIN', lineWidth: 0, sortMapEntries: true });

function caseIn(folder: string): AgentCase {
  const textOf = (name: string): string =>
    existsSync(join(folder, name)) ? readFileSync(join(folder, name), 'utf8') : '';
  const file = parse(textOf('case.yaml')) as CaseFile;
  const unknown = [
    ...Object.keys(file).filter((key) => !KEYS.includes(key)),
    ...readdirSync(folder).filter((name) => !ENTRIES.includes(name)),
  ];
  const calls = CALLS.filter((call) => call in file);
  if (unknown.length > 0 || calls.length !== 1 || file.title === undefined)
    throw new Error(`${folder}: needs a title and one of ${CALLS.join()}, and holds the unknown ${unknown.join()}`);
  return {
    ...file,
    stdout: textOf('agent-stdout.txt'),
    stderr: textOf('agent-stderr.txt'),
    expected: shown(parse(textOf('expected.yaml'))),
  };
}

export function agentCases(group: string, block: Block): AgentCase[] {
  refuseStrayFolders(CASES);
  const root = join(CASES, group, block);
  return readdirSync(root).map((name) => {
    const agentCase = caseIn(join(root, name));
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

const call = (harness: AgentHarness, { run, ask }: AgentCase): Promise<AgentReply> =>
  ask === undefined ? harness.run({ ...run, place: { kind: 'folder', root: PROJECT } } as AgentTask) : harness.ask(ask);

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

function whereabouts(fs: Fs, folder: AbsolutePath): string {
  if (folder === PROJECT) return folder;
  return `a temporary folder, ${fs.kindOf(folder, false) === undefined ? 'removed' : 'still there'} afterwards`;
}

const beyondTheShell = ({ environment }: ProcessRequest) =>
  Object.fromEntries(
    Object.entries(environment).filter(([name, value]) => name === 'PATH' || value !== ORDINARY_SHELL[name]),
  );

export async function startOf(agentCase: AgentCase): Promise<string> {
  const { settings, files = [], expected } = agentCase;
  const found: Record<string, string>[] = [];
  const ports = memoryPorts({
    variables: { ...ORDINARY_SHELL, ...OUTER },
    assets: ASSETS,
    files: Object.fromEntries(files.map((path) => [`${PROJECT}/${path}`, ''])),
    respond: ({ cwd }) => {
      found.push(Object.fromEntries(filesBelow(ports.fs, cwd)));
      return { code: 0, stdout: '', stderr: '', milliseconds: 0 };
    },
  });
  const refusal = await call(hostAgentHarness(ports, settings), agentCase).then(
    () => [],
    (error: unknown) => [{ error: messageOf(error) }],
  );
  const starts = ports.ran().map((request, index) => ({
    command: request.command,
    arguments: request.args,
    folder: whereabouts(ports.fs, request.cwd),
    'files in the folder': found[index],
    'time limit in seconds': (request.timeoutMilliseconds ?? Number.NaN) / 1_000,
    'environment beyond the shell': beyondTheShell(request),
  }));
  const [only, ...others] = [...starts, ...refusal];
  return withOpenText(shown(others.length === 0 ? only : [only, ...others]), expected);
}

export async function agentAnswerOf(agentCase: AgentCase): Promise<string> {
  const { stdout, stderr, ends } = agentCase;
  const ports = memoryPorts({
    variables: ORDINARY_SHELL,
    respond: () => ({ code: 0, milliseconds: 0, ...ends, stdout, stderr }),
  });
  const answer = await call(hostAgentHarness(ports), agentCase);
  const fields = ['output', 'stderr', 'exitCode', 'timedOut', 'toolCalls'];
  return shown(Object.fromEntries(Object.entries(answer).filter(([field]) => fields.includes(field))));
}

export function traitsOf({ traits = 'fake', settings }: AgentCase): string {
  const { skillFolder, toolCallsObserved, refusal } = hostAgentHarness(memoryPorts(), settings).traits(traits);
  return shown({ skillFolder, toolCallsObserved, ...(refusal === undefined ? {} : { refusal }) });
}
