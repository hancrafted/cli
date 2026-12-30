import { memoryAgentHarness, memoryCheckWorkshop, memoryPorts } from '@hancrafted/host/testing';
import type {
  AbsolutePath,
  AgentTask,
  CheckWorkshop,
  Fs,
  Io,
  PreparedCommit,
  ProcessRequest,
  ProcessResult,
} from '@hancrafted/kernel';
import { stringify } from 'yaml';
import { createIssueCommand } from '../../index.ts';
import { answerWith, evidenceOf, isAfter, replayConfig, replaySet } from './replay-set.pure.ts';
import type { LedgerEntry } from '../../standing/ledger.types.ts';
import type { ReplayResult } from '../replay-result.types.ts';
import type { Moment, Replayed, ReplayWorld, Script } from './replay-world.types.ts';

const cwd = '/project' as AbsolutePath;

export const SCORES = '/data/issue/octocat--tools/scores';

export const SOLVED_FILE = '/project/evals/issue/checks/already-solved.json';

export const STANDINGS = '/data/issue/octocat--tools/standings';

const SET_FILE = '/project/evals/issue/checks/set.json';

const SKILL_ASSET = 'packages/issue/assets/triage/SKILL.md';

const EVIDENCE_SKILL_ASSET = 'packages/issue/assets/triage-evidence/SKILL.md';

function gitOf({ missing = [], fileInCommit, gitDies }: ReplayWorld) {
  return ({ args }: ProcessRequest): ProcessResult => {
    const [, kind, object = ''] = args;
    if (kind === 'blob') {
      const code = fileInCommit === undefined ? 128 : 0;
      return { code: gitDies === true ? null : code, stdout: fileInCommit ?? '', stderr: '', milliseconds: 1 };
    }
    const code = missing.some((commit) => object.startsWith(commit)) ? 128 : 0;
    return { code, stdout: '', stderr: '', milliseconds: 1 };
  };
}

function standingsIn({ fs }: MemoryPorts): readonly LedgerEntry[] {
  return (fs.list(STANDINGS as AbsolutePath) ?? []).map(({ name }) => {
    const read = fs.read(`${STANDINGS}/${name}` as AbsolutePath);
    return JSON.parse(read.kind === 'text' ? read.text : '{}') as LedgerEntry;
  });
}

function portsOf(world: ReplayWorld) {
  const { set = replaySet(), solved = [], config = replayConfig(), files = {} } = world;
  const ports = memoryPorts({
    files: {
      '/project/issue-triage.config.yaml': stringify(config),
      [SET_FILE]: JSON.stringify(set),
      [SOLVED_FILE]: JSON.stringify(solved),
      '/clones/tools/HEAD': 'a clone',
      ...files,
    },
    assets: { [SKILL_ASSET]: world.skill ?? '# Triage', [EVIDENCE_SKILL_ASSET]: '# Evidence' },
    startedAt: Date.UTC(2026, 11, 30, 10),
    respond: gitOf(world),
    ...world.seed,
  });
  const write: Fs['write'] = (path, text, mode) => {
    world.beforeWrite?.(path, ports.fs);
    ports.fs.write(path, text, mode);
  };
  return { ...ports, fs: { ...ports.fs, write } };
}

type MemoryPorts = ReturnType<typeof portsOf>;

function momentOf({ fs, clock }: MemoryPorts): Moment {
  const names = (fs.list(SCORES as AbsolutePath) ?? []).map(({ name }) => name);
  const file = `${SCORES}/${names.find((name) => name.endsWith('.json')) ?? ''}`;
  const read = fs.read(file as AbsolutePath);
  const text = read.kind === 'text' ? read.text : '';
  return {
    file,
    text,
    result: () => JSON.parse(text) as ReplayResult,
    async sleep(milliseconds) {
      await clock.sleep(milliseconds);
    },
  };
}

interface Watched {
  readonly ports: MemoryPorts;
  readonly world: ReplayWorld;
  readonly asked: Replayed['asked'][number][];
  readonly events: string[];
  readonly counted: (key: string) => number;
}

function counter(): Watched['counted'] {
  const counts = new Map<string, number>();
  return (key) => {
    counts.set(key, (counts.get(key) ?? 0) + 1);
    return counts.get(key) ?? 0;
  };
}

const outcome = ({ world }: Watched, each: Script) =>
  world.run?.(each) ?? { exitCode: each.script.startsWith('test -e fixed') && isAfter(each.commit) ? 10 : 20 };

function memoryOf(watched: Watched, commit: string) {
  const { world, counted } = watched;
  let nth = 0;
  return memoryCheckWorkshop({
    problem: () => world.problem?.(commit, counted(`prepare ${commit}`)),
    run: (script, turn) => {
      if (turn === 1) nth = counted(`check ${commit} ${script}`);
      return outcome(watched, { script, commit, turn, nth });
    },
  });
}

function watching(watched: Watched, commit: string, prepared: PreparedCommit): PreparedCommit {
  const { world, asked, events } = watched;
  const name = commit.slice(0, 1);
  let looked = 0;
  events.push(`open ${name}`);
  return {
    ...prepared,
    async check(script, limit) {
      asked.push({ script, commit, ...limit });
      events.push(`check ${name}`);
      await world.beforeCheck?.(commit, momentOf(watched.ports));
      if (world.blind?.(commit, (looked += 1)) === true) {
        return { verdict: 'unusable', runs: [], reasons: ['the log of the system could not be read'] };
      }
      return prepared.check(script, limit);
    },
    async close() {
      events.push(`close ${name}`);
      await prepared.close();
      world.beforeClose?.(commit, watched.counted(`close ${commit}`));
    },
  };
}

function workshopOf(world: ReplayWorld, ports: MemoryPorts) {
  const watched: Watched = { ports, world, asked: [], events: [], counted: counter() };
  const commands: (readonly string[])[] = [];
  const workshop: CheckWorkshop = {
    async prepare(place, prepare) {
      commands.push(prepare);
      await world.beforePrepare?.(momentOf(ports));
      const prepared = await memoryOf(watched, place.commit).prepare(place, prepare);
      return watching(watched, place.commit, prepared);
    },
  };
  return { workshop, asked: watched.asked, events: watched.events, commands };
}

function harnessOf({ answer, failing, leftBehind, evidence = () => evidenceOf(), traits = {} }: ReplayWorld) {
  const run = (task: AgentTask) =>
    failing?.(task) ??
    answer?.(task) ?? {
      ...(leftBehind === undefined ? {} : { leftBehind }),
      output: answerWith(evidence(task)),
      milliseconds: 2_000,
      usage: { inputTokens: 1_000, outputTokens: 50 },
    };
  return memoryAgentHarness({ run, traits });
}

function leftBy(ports: MemoryPorts): Pick<Replayed, 'stored' | 'standings' | 'textOf'> {
  const stored = (ports.fs.list(SCORES as AbsolutePath) ?? []).map((entry) => `${SCORES}/${entry.name}`).toSorted();
  const textOf = (suffix: string): string => {
    const read = ports.fs.read((stored.find((file) => file.endsWith(suffix)) ?? '/nothing') as AbsolutePath);
    return read.kind === 'text' ? read.text : '';
  };
  return { stored, standings: standingsIn(ports), textOf };
}

export async function replay(world: ReplayWorld = {}): Promise<Replayed> {
  const ports = portsOf(world);
  const agentHarness = harnessOf(world);
  const { workshop, asked, events, commands } = workshopOf(world, ports);
  const told = { out: '', err: '' };
  const io: Io = {
    out: (text) => void (told.out += text),
    err: (text) => void (told.err += text),
    readStdin: async () => '',
  };
  const command = createIssueCommand(
    { ...ports, agentHarness, checkWorkshop: workshop },
    { version: world.version ?? '1.2.3' },
  );
  const argv = world.argv ?? ['--clones', '/clones', '--model', 'm1'];
  const code = await command.run(['score', 'checks', ...argv], io, cwd);
  const ran = { tasks: agentHarness.tasks(), ran: ports.ran(), asked, events, commands };
  return { code, ...told, ...ran, ...leftBy(ports) };
}

const fileOf = ({ stored }: Replayed): string => stored.find((file) => file.endsWith('.json')) ?? '';

export function after(
  first: Replayed,
  option: '--rescore' | '--continue',
  { argv = [], files = {}, ...world }: ReplayWorld = {},
): Promise<Replayed> {
  const file = fileOf(first);
  return replay({
    ...world,
    files: { [file]: first.textOf('.json'), ...files },
    argv: [option, file, ...(option === '--continue' ? ['--clones', '/clones'] : []), ...argv],
  });
}
