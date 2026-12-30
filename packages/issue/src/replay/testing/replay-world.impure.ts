import { memoryAgentHarness, memoryCheckWorkshop, memoryPorts } from '@hancrafted/host/testing';
import type {
  AbsolutePath,
  AgentTask,
  CheckWorkshop,
  Io,
  PreparedCommit,
  ProcessRequest,
  ProcessResult,
} from '@hancrafted/kernel';
import { stringify } from 'yaml';
import { createIssueCommand } from '../../index.ts';
import { answerWith, evidenceOf, isAfter, replayConfig, replaySet } from './replay-set.pure.ts';
import type { Replayed, ReplayWorld, Script } from './replay-world.types.ts';

const cwd = '/project' as AbsolutePath;

export const SCORES = '/data/issue/octocat--tools/scores';

export const SOLVED_FILE = '/project/evals/issue/checks/already-solved.json';

const SET_FILE = '/project/evals/issue/checks/set.json';

const SKILL_ASSET = 'packages/issue/assets/triage/SKILL.md';

const EVIDENCE_SKILL_ASSET = 'packages/issue/assets/triage-evidence/SKILL.md';

function gitOf({ missing = [] }: ReplayWorld) {
  return ({ args }: ProcessRequest): ProcessResult => {
    const [, , object = ''] = args;
    const code = missing.some((commit) => object.startsWith(commit)) ? 128 : 0;
    return { code, stdout: '', stderr: '', milliseconds: 1 };
  };
}

function portsOf(world: ReplayWorld) {
  const { set = replaySet(), solved = [], config = replayConfig(), files = {} } = world;
  return memoryPorts({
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
}

interface Watched {
  readonly world: ReplayWorld;
  readonly asked: Omit<Script, 'turn' | 'nth'>[];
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
    async check(script) {
      asked.push({ script, commit });
      events.push(`check ${name}`);
      await world.beforeCheck?.(commit);
      if (world.blind?.(commit, (looked += 1)) === true) {
        return { verdict: 'unusable', runs: [], reasons: ['the log of the system could not be read'] };
      }
      return prepared.check(script);
    },
    async close() {
      events.push(`close ${name}`);
      await prepared.close();
    },
  };
}

function workshopOf(world: ReplayWorld) {
  const watched: Watched = { world, asked: [], events: [], counted: counter() };
  const commands: (readonly string[])[] = [];
  const workshop: CheckWorkshop = {
    async prepare(place, prepare) {
      commands.push(prepare);
      const prepared = await memoryOf(watched, place.commit).prepare(place, prepare);
      return watching(watched, place.commit, prepared);
    },
  };
  return { workshop, asked: watched.asked, events: watched.events, commands };
}

function harnessOf({ answer, evidence = () => evidenceOf(), traits = {} }: ReplayWorld) {
  const run = (task: AgentTask) =>
    answer?.(task) ?? {
      output: answerWith(evidence(task)),
      milliseconds: 2_000,
      usage: { inputTokens: 1_000, outputTokens: 50 },
    };
  return memoryAgentHarness({ run, traits });
}

export async function replay(world: ReplayWorld = {}): Promise<Replayed> {
  const ports = portsOf(world);
  const agentHarness = harnessOf(world);
  const { workshop, asked, events, commands } = workshopOf(world);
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
  const argv = world.argv ?? ['--clones', '/clones', '--model', 'm'];
  const code = await command.run(['score', 'checks', ...argv], io, cwd);
  const stored = (ports.fs.list(SCORES as AbsolutePath) ?? []).map((entry) => `${SCORES}/${entry.name}`).toSorted();
  const textOf = (suffix: string): string => {
    const read = ports.fs.read((stored.find((file) => file.endsWith(suffix)) ?? '/nothing') as AbsolutePath);
    return read.kind === 'text' ? read.text : '';
  };
  return { code, ...told, tasks: agentHarness.tasks(), asked, events, commands, stored, textOf };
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
