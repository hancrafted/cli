import { LEDGER, SCORES, SET_FILE } from '../../fixtures/triage-world.impure.ts';
import { memoryAgentHarness, memoryCheckWorkshop, memoryPorts, type MemorySeed } from '@hancrafted/host/testing';
import type { AbsolutePath, AgentAnswer, AgentHarness, AgentTask, Fs, Io } from '@hancrafted/kernel';
import { stringify } from 'yaml';
import { scoreSet } from '../../fixtures/score-fixtures.pure.ts';
import { configDocument } from '../../fixtures/triage-fixtures.pure.ts';
import { createIssueCommand } from '../../index.ts';
import type { LedgerEntry } from '../../standing/ledger.types.ts';
import type { AskedJev, Picks, SentQuestion, ScoredWorld, World } from './score-world.types.ts';

export const cwd = '/project' as AbsolutePath;
const CONFIG_FILE = '/project/issue-triage.config.yaml';
export const CORRECTIONS_FILE = '/project/evals/issue/labels/corrections.json';
const SKILL_ASSET = 'skills/triage-ticket/references/label-ticket.md';
const EVIDENCE_SKILL_ASSET = 'packages/issue/assets/prompts/triage-evidence.md';
export const KEY = 'sk-made-up-key';

export const RIGHT: Picks = {
  'The markdown check is broken': ['bug', ['markdown']],
  'Add a slot command': ['feature', ['slots', 'markdown']],
  'Tidy the workflow': ['bug', ['none']],
  'Add an option': ['feature', ['markdown']],
};

export const titleIn = (message: string): string => Object.keys(RIGHT).find((title) => message.includes(title)) ?? '';

export function answerFor(picks: Picks, task: AgentTask): Partial<AgentAnswer> {
  const title = titleIn(task.message);
  const [type, domains] = picks[title] ?? ['bug', ['none']];
  const choice = (value: string) => ({ value, reason: `because ${value}`, quote: title });
  const fields = { type: [choice(type)], domain: domains.map(choice), concern: [] };
  return {
    output: JSON.stringify({ fields }),
    milliseconds: 2_000,
    usage: { inputTokens: 1_000, outputTokens: 50 },
  };
}

export const SET_BLOB = 'feedfacefeedfacefeedfacefeedfacefeedface';

export const OTHER_BLOB = 'c0ffeec0ffeec0ffeec0ffeec0ffeec0ffeec0ff';

const gitOf =
  ({ tree = { 'README.md': OTHER_BLOB }, top = '/project' }: World): NonNullable<MemorySeed['respond']> =>
  ({ args }) => {
    const answers: Readonly<Record<string, string>> = {
      'rev-parse': `${top}\n`,
      'hash-object': `${SET_BLOB}\n`,
      'ls-tree': Object.entries(tree)
        .map(([path, hash]) => `100644 blob ${hash}\t${path}\0`)
        .join(''),
    };
    return { code: 0, stdout: answers[args[0] ?? ''] ?? '', stderr: '', milliseconds: 1 };
  };

function filesOf({ set = scoreSet(), corrections = [], config = configDocument(), files = {} }: World) {
  return {
    [CONFIG_FILE]: stringify(config),
    [SET_FILE]: JSON.stringify(set),
    [CORRECTIONS_FILE]: JSON.stringify(corrections),
    ...files,
  };
}

const offline: typeof fetch = () => Promise.reject(new Error('no network in a test'));

function harnessOf({ picks = RIGHT, answer, traits = {} }: World) {
  return memoryAgentHarness({ run: answer ?? ((task: AgentTask) => answerFor(picks, task)), traits });
}

function portsOf(world: World) {
  const ports = memoryPorts({
    files: filesOf(world),
    assets: { [SKILL_ASSET]: world.skill ?? '# Triage', [EVIDENCE_SKILL_ASSET]: '# Evidence' },
    startedAt: Date.UTC(2026, 11, 30, 10),
    variables: world.apiKey === undefined ? {} : { REQUESTY_API_KEY: world.apiKey },
    respond: gitOf(world),
    ...world.seed,
  });
  const write: Fs['write'] = (path, text, mode) => {
    if (path.includes('.lock-')) world.locked?.(path);
    else world.beforeWrite?.(path);
    ports.fs.write(path, text, mode);
  };
  return { ...ports, fs: { ...ports.fs, write } };
}

function standingsIn(fs: Fs): readonly LedgerEntry[] {
  return (fs.list(LEDGER) ?? []).map(({ name }) => {
    const read = fs.read(`${LEDGER}/${name}` as AbsolutePath);
    return JSON.parse(read.kind === 'text' ? read.text : '{}') as LedgerEntry;
  });
}

const jevAccessOf = ({ live = true, fetch: send = offline, keychain = {}, keychainAsked }: World) => ({
  live,
  fetch: send,
  savedPassword: async ({ service }: { readonly service: string }) => {
    keychainAsked?.(service);
    return keychain[service];
  },
  stopAfter: () => new AbortController().signal,
});

export async function score(world: World = {}) {
  const paths: string[] = [];
  const ports = portsOf({ ...world, beforeWrite: (path) => (paths.push(path), world.beforeWrite?.(path)) });
  const agentHarness = harnessOf(world);
  const told = { out: '', err: '' };
  const io: Io = {
    out: (text) => void (told.out += text),
    err: (text) => void (told.err += text),
    readStdin: async () => '',
  };
  const jev = jevAccessOf(world);
  const command = createIssueCommand(
    { ...ports, agentHarness: unused(), checkWorkshop: memoryCheckWorkshop(), scoreHarness: agentHarness, jev },
    { version: world.version ?? '1.2.3' },
  );
  const code = await command.run(['score', 'labels', ...(world.argv ?? ['--model', 'm1'])], io, cwd);
  const stored = (ports.fs.list(SCORES) ?? []).map((entry) => `${SCORES}/${entry.name}`).toSorted();
  const textOf = (suffix: string): string => {
    const read = ports.fs.read((stored.find((file) => file.endsWith(suffix)) ?? '/nothing') as AbsolutePath);
    return read.kind === 'text' ? read.text : '';
  };
  const standings = standingsIn(ports.fs);
  return { code, ...told, tasks: agentHarness.tasks(), stored, standings, textOf, ran: ports.ran(), written: paths };
}

const unused = (): AgentHarness => memoryAgentHarness({ run: () => Promise.reject(new Error('the wrong harness')) });

export const lines = (text: string): string[] => text.split('\n');

export const titlesOf = ({ tasks }: ScoredWorld): string[] => tasks.map((task) => titleIn(task.message));

export const resultOf = (actual: ScoredWorld) => JSON.parse(actual.textOf('.json')) as never;

export const fileOf = ({ stored }: ScoredWorld): string => stored.find((file) => file.endsWith('.json')) ?? '';

export function after(
  first: ScoredWorld,
  option: '--rescore' | '--jev' | '--continue',
  world: World = {},
): Promise<ScoredWorld> {
  const file = fileOf(first);
  const files = { ...world.files, [file]: world.files?.[file] ?? first.textOf('.json') };
  return score({ ...world, files, argv: [option, file, ...(world.argv ?? [])] });
}

export const failing =
  (failure: () => Partial<AgentAnswer> | Promise<Partial<AgentAnswer>>, ...titles: string[]) =>
  (task: AgentTask): Partial<AgentAnswer> | Promise<Partial<AgentAnswer>> =>
    titles.includes(titleIn(task.message)) ? failure() : answerFor(RIGHT, task);

export const noQuota = () => ({ exitCode: 1, stderr: 'You have no quota left', milliseconds: 10 });

const answerOfQuestion = (question: SentQuestion) =>
  question.type === 'choice'
    ? { type: 'choice', choice: 'bug' }
    : { type: 'noul', noul: question.instructions.includes('"markdown"') ? 0.5 : 0.49 };

export const answersTo = ({ questions }: AskedJev['body']) =>
  Object.fromEntries(Object.entries(questions).map(([id, question]) => [id, answerOfQuestion(question)]));

export function jevStandIn(respond?: (asked: AskedJev, count: number) => Response) {
  const asked: AskedJev[] = [];
  const fetched: typeof fetch = async (input, init) => {
    const body = JSON.parse(init?.body as string) as AskedJev['body'];
    const request = { url: input as string, headers: init?.headers as Record<string, string>, body };
    asked.push(request);
    if (respond !== undefined) return respond(request, asked.length);
    return Response.json({ answers: answersTo(body), usage: { input_tokens: 1_000_000, output_tokens: 0 } });
  };
  return { fetch: fetched, asked };
}

export function configThatWrites() {
  const { parts, writes, ...document } = configDocument();
  const labels = { ...parts.labels, step: 2, since: '2026-12-30T10:00:00Z' };
  return { ...document, parts: { ...parts, labels }, writes: { ...writes, close: false } };
}

export function otherMeaning() {
  const { fields, ...document } = configDocument();
  return { ...document, fields: { ...fields, type: { ...fields.type, meaning: 'another meaning' } } };
}

export const correct = (id: string, field: string, value: string) => ({
  case: id,
  field,
  expected: { must: [value], may: [value] },
  reason: 'it moved',
  by: 'han',
});
