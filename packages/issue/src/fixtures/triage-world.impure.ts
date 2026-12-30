import type { AbsolutePath, AgentTask, Io, Ports, ProcessRequest, ProcessResult } from '@hancrafted/kernel';
import { stringify } from 'yaml';
import { DECISION_LINE, DECISION_FILE, evidenceAnswer, evidenceDocument } from './evidence-fixtures.pure.ts';
import { createIssueCommand, type IssuePorts } from '../index.ts';
import { standInGithub } from './stand-in-github.impure.ts';
import { configDocument, goodAnswer } from './triage-fixtures.pure.ts';
import type { Memory, WorldChanges } from './triage-world.types.ts';

const CWD = '/project' as AbsolutePath;

const CONFIG_FILE = '/project/issue-triage.config.yaml' as AbsolutePath;

const SKILL_ASSET = 'packages/issue/assets/triage/SKILL.md';

const SINCE = '2026-12-01T00:00:00Z';

export const COMMIT = 'c0ffee';

const EVIDENCE_SKILL_ASSET = 'packages/issue/assets/triage-evidence/SKILL.md';

export const RECORDS = '/data/issue/octocat--tools/decisions' as AbsolutePath;

export const INTENTS = '/data/issue/octocat--tools/intents' as AbsolutePath;

const stepped = (step: 1 | 2, since: string = SINCE) => ({ step, ...(step === 2 ? { since } : {}) });

const onStep = (fields: readonly string[], step: 1 | 2) => ({ fields, ...stepped(step) });

function configText(changes: WorldChanges): string {
  const { writes = {}, labelsStep = 1, concernStep = 1, tweak = (same) => same, evidence } = changes;
  const plain = configDocument();
  const document = evidence === undefined ? plain : evidenceDocument(plain);
  return stringify(
    tweak({
      ...document,
      parts: {
        ...document.parts,
        labels: onStep(['type', 'domain'], labelsStep) as (typeof document.parts)['labels'],
        concern: onStep(['concern'], concernStep) as (typeof document.parts)['concern'],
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
    closing: { ...parts.closing, moves: ['done', 'no-longer-applicable'], ...stepped(step, since) },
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

function gitAnswer({ args }: ProcessRequest, { evidence }: WorldChanges): ProcessResult {
  const ok = (stdout: string): ProcessResult => ({ code: 0, stdout, stderr: '', milliseconds: 1 });
  if (args[0] === 'rev-parse') return ok(`${COMMIT}\n`);
  const files: Readonly<Record<string, string>> = { [DECISION_FILE]: DECISION_LINE, ...evidence?.files };
  const [, path = ''] = (args[2] ?? '').split(`${COMMIT}:`);
  const text = files[path];
  return text === undefined ? { code: 128, stdout: '', stderr: 'no such path', milliseconds: 1 } : ok(text);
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
  return { github, sent, ports: { ...ports, fs: { ...ports.fs, ...changes.fs?.(ports.fs) } } };
}

const runnerOf =
  (ports: IssuePorts) =>
  async (...argv: string[]) => {
    const written = { out: '', err: '' };
    const io: Io = {
      out: (text) => void (written.out += text),
      err: (text) => void (written.err += text),
      readStdin: async () => '',
    };
    await ports.clock.sleep(1000);
    const code = await createIssueCommand(ports, { version: '0.0.0' }).run(argv, io, CWD);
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
  const run = runnerOf({ ...ports, agentHarness, checkWorkshop });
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
