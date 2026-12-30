import type { AbsolutePath, AgentTask, Io, Ports, ProcessRequest, ProcessResult } from '@hancrafted/kernel';
import { parse, stringify } from 'yaml';
import { DECISION_LINE, DECISION_FILE, evidenceAnswer, evidenceDocument } from './evidence-fixtures.pure.ts';
import { createIssueCommand, type IssuePorts } from '../index.ts';
import { earnedEntries, MODEL, scoreText, SET_TEXT } from './standing-fixtures.pure.ts';
import type { EarnedSeed } from './standing-fixtures.types.ts';
import { standInGithub } from './stand-in-github.impure.ts';
import { configDocument, goodAnswer } from './triage-fixtures.pure.ts';
import type { Memory, WorldChanges } from './triage-world.types.ts';

const CWD = '/project' as AbsolutePath;

const CONFIG_FILE = '/project/issue-triage.config.yaml' as AbsolutePath;

const SKILL_ASSET = 'skills/triage-ticket/references/label-ticket.md';

const SINCE = '2026-12-01T00:00:00Z';

export const COMMIT = 'c0ffee';

const EVIDENCE_SKILL_ASSET = 'packages/issue/assets/prompts/triage-evidence.md';

export const RECORDS = '/data/issue/octocat--tools/decisions' as AbsolutePath;

export const INTENTS = '/data/issue/octocat--tools/intents' as AbsolutePath;

const stepped = (step: 1 | 2, since: string = SINCE) => ({
  step,
  bar: { score: 'labels' as const },
  ...(step === 2 ? { since } : {}),
});

const KEEPS = { of: 40, least: 36 };

const onStep = (fields: string[], step: 1 | 2, since?: string) => ({
  fields,
  ...stepped(step, since),
  bar: { score: 'labels' as const, keeps: KEEPS },
});

function configText(changes: WorldChanges): string {
  const { writes = {}, labelsStep = 1, concernStep = 1, tweak = (same) => same, evidence } = changes;
  const plain = configDocument();
  const document = evidence === undefined ? plain : evidenceDocument(plain);
  return stringify(
    tweak({
      ...document,
      parts: {
        ...document.parts,
        labels: onStep(['type', 'domain'], labelsStep, changes.labelsSince),
        concern: onStep(['concern'], concernStep),
        ...movingParts(document.parts, changes.moving),
      },
      writes: { ...document.writes, ...writes },
    }),
  );
}

function movingParts(parts: ReturnType<typeof configDocument>['parts'], moving: WorldChanges['moving']) {
  if (moving === undefined) return {};
  const { step = 2, since } = moving;
  return {
    closing: { ...parts.closing, transitions: ['done', 'no-longer-applicable'], ...stepped(step, since) },
    ready: { ...parts.ready, ...stepped(step, since) },
  } as Pick<typeof parts, 'closing' | 'ready'>;
}

const outputOf = (answer: unknown): string => (typeof answer === 'string' ? answer : JSON.stringify(answer));

const answerTo = (answer: unknown, task: AgentTask): unknown =>
  typeof answer === 'function' ? (answer as (task: AgentTask) => unknown)(task) : answer;

const jsonFilesIn =
  ({ fs }: Pick<Ports, 'fs'>, folder: AbsolutePath) =>
  (): Record<string, unknown>[] =>
    (fs.list(folder) ?? []).map(({ name }) => {
      const read = fs.read(`${folder}/${name}` as AbsolutePath);
      return JSON.parse(read.kind === 'text' ? read.text : '{}') as Record<string, unknown>;
    });

const WITHOUT_AN_ANSWER_KEY: ReadonlySet<string> = new Set(['hash-object', 'ls-tree']);

function fileOf(object: string, files: Readonly<Record<string, string>> = {}): string | undefined {
  const [, path = ''] = object.split(`${COMMIT}:`);
  return { [DECISION_FILE]: DECISION_LINE, ...files }[path];
}

function gitAnswer({ args }: ProcessRequest, { evidence }: WorldChanges): ProcessResult {
  const ok = (stdout: string): ProcessResult => ({ code: 0, stdout, stderr: '', milliseconds: 1 });
  const [command = ''] = args;
  if (command === 'rev-parse') return ok(`${COMMIT}\n`);
  if (WITHOUT_AN_ANSWER_KEY.has(command)) return ok('');
  const text = fileOf(args[2] ?? '', evidence?.files);
  return text === undefined ? { code: 128, stdout: '', stderr: 'no such path', milliseconds: 1 } : ok(text);
}

export const SET_FILE = '/project/evals/issue/labels/set.json' as AbsolutePath;

const CORRECTIONS_FILE = '/project/evals/issue/labels/corrections.json' as AbsolutePath;

export const SCORES = '/data/issue/octocat--tools/scores' as AbsolutePath;

export const LEDGER = '/data/issue/octocat--tools/standings' as AbsolutePath;

function measure(ports: Pick<Ports, 'fs' | 'hash'>, changes: WorldChanges): void {
  const { fields, parts } = parse(configText(changes)) as Pick<EarnedSeed, 'fields' | 'parts'>;
  ports.fs.makeDirectory('/project/evals/issue/labels' as AbsolutePath, false);
  ports.fs.makeDirectory(SCORES, false);
  ports.fs.write(SET_FILE, SET_TEXT);
  ports.fs.write(CORRECTIONS_FILE, '[]');
  const seed = { hash: ports.hash, fields, skill: '# Triage', ...(changes.measured || {}) };
  ports.fs.write(`${SCORES}/earned.json` as AbsolutePath, scoreText(seed));
  if (changes.ledger === false) return;
  ports.fs.makeDirectory(LEDGER, false);
  const skill = changes.evidence === undefined ? '# Triage' : '# Triage# Evidence';
  for (const entry of earnedEntries({ ...seed, parts, skill, at: undefined }))
    ports.fs.write(`${LEDGER}/${entry.part}.json` as AbsolutePath, JSON.stringify(entry));
}

function withModel(ports: IssuePorts, argv: readonly string[]): readonly string[] {
  const config = ports.fs.read(CONFIG_FILE);
  const isOnStepTwo = config.kind === 'text' && config.text.includes('step: 2');
  return argv[0] === 'triage' && isOnStepTwo && !argv.includes('--model') ? [...argv, '--model', MODEL] : argv;
}

function portsOf({ memoryPorts }: Memory, changes: WorldChanges) {
  const github = standInGithub();
  github.add(12);
  const sent: ProcessRequest[] = [];
  const ports = memoryPorts({
    files: { [CONFIG_FILE]: configText(changes) },
    assets: { [SKILL_ASSET]: '# Triage', [EVIDENCE_SKILL_ASSET]: '# Evidence' },
    variables: changes.variables ?? {},
    startedAt: Date.parse('2026-12-30T10:00:00Z'),
    respond: async (request) => {
      sent.push(request);
      await github.beforeCall(request.args.join(' '));
      return request.command === 'git' ? gitAnswer(request, changes) : github.respond(request);
    },
  });
  github.useClock(() => ports.clock.now());
  if (changes.measured !== false) measure(ports, changes);
  return { github, sent, ports: { ...ports, fs: { ...ports.fs, ...changes.fs?.(ports.fs) } } };
}

const runnerOf =
  (ports: IssuePorts, changes: WorldChanges) =>
  async (...argv: string[]) => {
    const written = { out: '', err: '' };
    const io: Io = {
      out: (text) => void (written.out += text),
      err: (text) => void (written.err += text),
      readStdin: async () => '',
    };
    await ports.clock.sleep(1000);
    const code = await createIssueCommand(ports, { version: '0.0.0' }).run(
      changes.model === false ? argv : withModel(ports, argv),
      io,
      CWD,
    );
    return { code, ...written };
  };

export function triageWorld(memory: Memory, changes: WorldChanges = {}) {
  const { github, sent, ports } = portsOf(memory, changes);
  const spend = (milliseconds: number) => ports.clock.sleep(milliseconds);
  let { answer = changes.evidence === undefined ? goodAnswer() : evidenceAnswer() } = changes;
  const checkWorkshop = memory.memoryCheckWorkshop({
    run: (script, turn) => changes.evidence?.run?.(script, turn) ?? { exitCode: 20 },
    problem: () => changes.evidence?.problem,
  });
  const agentHarness = memory.memoryAgentHarness({
    traits: { efforts: ['high'] },
    run: async (task) => {
      await changes.during?.(github, spend);
      const { usage, refusedConnections } = changes;
      return { output: outputOf(answerTo(answer, task)), usage, refusedConnections, ...changes.ending };
    },
  });
  const run = runnerOf({ ...ports, agentHarness, checkWorkshop }, changes);
  return {
    ...{ github, ports, sent, spend, run, checkWorkshop },
    answerWith: (next: unknown) => void (answer = next),
    calls: () => sent.map(({ args }) => args.join(' ')),
    records: jsonFilesIn(ports, RECORDS),
    intents: jsonFilesIn(ports, INTENTS),
    configText: () => ports.fs.read(CONFIG_FILE),
    configure: (next: WorldChanges) => ports.fs.write(CONFIG_FILE, configText({ ...changes, ...next })),
    tasks: () => agentHarness.tasks(),
  };
}
