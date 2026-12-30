import type { AbsolutePath, AgentTask, Io, Ports, ProcessRequest } from '@hancrafted/kernel';
import { stringify } from 'yaml';
import { createIssueCommand, type IssuePorts } from '../index.ts';
import { standInGithub } from './stand-in-github.impure.ts';
import { configDocument, goodAnswer } from './triage-fixtures.pure.ts';
import type { Memory, WorldChanges } from './triage-world.types.ts';

const CWD = '/project' as AbsolutePath;

const CONFIG_FILE = '/project/issue-triage.config.yaml' as AbsolutePath;

const SKILL_ASSET = 'packages/issue/assets/triage/SKILL.md';

const SINCE = '2026-12-01T00:00:00Z';

export const RECORDS = '/data/issue/octocat--tools/decisions' as AbsolutePath;

export const INTENTS = '/data/issue/octocat--tools/intents' as AbsolutePath;

const onStep = (fields: readonly string[], step: 1 | 2) => ({ fields, step, ...(step === 2 ? { since: SINCE } : {}) });

function configText({ writes = {}, labelsStep = 1, concernStep = 1, tweak = (same) => same }: WorldChanges): string {
  const document = configDocument();
  return stringify(
    tweak({
      ...document,
      parts: {
        ...document.parts,
        labels: onStep(['type', 'domain'], labelsStep) as (typeof document.parts)['labels'],
        concern: onStep(['concern'], concernStep) as (typeof document.parts)['concern'],
      },
      writes: { ...document.writes, ...writes },
    }),
  );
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

function portsOf({ memoryPorts }: Memory, changes: WorldChanges) {
  const github = standInGithub();
  github.add(12);
  const sent: ProcessRequest[] = [];
  const ports = memoryPorts({
    files: { [CONFIG_FILE]: configText(changes) },
    assets: { [SKILL_ASSET]: '# Triage' },
    variables: changes.variables ?? {},
    startedAt: Date.parse('2026-12-30T10:00:00Z'),
    respond: async (request) => {
      sent.push(request);
      await github.beforeCall(request.args.join(' '));
      return github.respond(request);
    },
  });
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
  let { answer = goodAnswer() } = changes;
  const agentHarness = memory.memoryAgentHarness({
    traits: { efforts: ['high'] },
    run: async (task) => {
      await changes.during?.(github, spend);
      const { usage, refusedConnections } = changes;
      return { output: outputOf(answerTo(answer, task)), usage, refusedConnections, ...changes.ending };
    },
  });
  const run = runnerOf({ ...ports, agentHarness });
  return {
    ...{ github, ports, sent, spend, run },
    answerWith: (next: unknown) => void (answer = next),
    calls: () => sent.map(({ args }) => args.join(' ')),
    records: jsonFilesIn(ports, RECORDS),
    intents: jsonFilesIn(ports, INTENTS),
    configText: () => ports.fs.read(CONFIG_FILE),
    tasks: () => agentHarness.tasks(),
  };
}
