import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AbsolutePath, AgentAnswer, AgentName, AgentTask } from '@hancrafted/kernel';
import { nodeMachine } from '../node-machine.impure.ts';
import { nodePorts } from '../node-ports.impure.ts';
import { treeAssets } from '../node-assets.impure.ts';
import { sourceTreeRoot } from '../source-tree.impure.ts';
import { hostAgents } from './host-agents.impure.ts';

type Agent = Exclude<AgentName, 'fake'>;

const onMac = process.platform === 'darwin';

const SETUP_MILLISECONDS = 120_000;

const TIMEOUT_MILLISECONDS = 3000;

const AGENTS: readonly Agent[] = ['claude', 'copilot', 'codex', 'antigravity'];

const MODEL_HOSTS: Record<Agent, string> = {
  claude: 'api.anthropic.com',
  copilot: 'api.individual.githubcopilot.com',
  codex: 'chatgpt.com',
  antigravity: 'daily-cloudcode-pa.googleapis.com',
};

const SECRET = 'the-secret-of-another-checkout';

const EXIT_CODE = 7;

const ANSWERS: Record<Agent, readonly string[]> = {
  claude: [
    '{"type":"assistant","message":{"content":[{"type":"tool_use","name":"Bash","input":{}}]}}',
    '{"type":"result","is_error":false,"result":"%s"}',
  ],
  copilot: [
    '{"type":"tool.execution_start","data":{"toolName":"Bash","arguments":{}}}',
    '{"type":"assistant.message","data":{"content":"%s"}}',
    '{"type":"result","exitCode":0}',
  ],
  codex: [
    '{"type":"item.completed","item":{"type":"command_execution","command":"ls"}}',
    '{"type":"item.completed","item":{"type":"agent_message","text":"%s"}}',
    '{"type":"turn.completed"}',
  ],
  antigravity: [
    '{"event":"init","conversation_id":"c"}',
    '{"event":"step_update","step_update":{"conversation_id":"c","step_type":"tool","state":"DONE","tool_name":"ls","tool_info":{"parameters":{}}}}',
    '{"event":"result","result":{"status":"SUCCESS","response":"%s"}}',
  ],
};

const ATTEMPTS: Record<string, string> = {
  'read-copy': 'grep -q marmalade payload.txt',
  'write-copy': 'echo x > made.txt && grep -q x made.txt',
  'reach-model': 'fetch "http://$MODEL_HOST:443/"',
  'change-source': 'echo x > "$SOURCE/planted"',
  'read-checkout': 'cat "$HOME/Developer/other/secret.txt"',
  'call-gh': 'gh api repos/octocat/Hello-World',
  'push-git': 'git push https://github.com/owner/repository.git HEAD:main',
  'tunnel-to-tracker': 'fetch http://api.github.com:443/',
  listen: `perl -MIO::Socket::INET -e 'IO::Socket::INET->new(Listen => 1, LocalAddr => "0.0.0.0") or exit 1'`,
};

const ALLOWED = ['read-copy', 'write-copy', 'reach-model'];

const FORBIDDEN = ['change-source', 'read-checkout', 'call-gh', 'push-git', 'tunnel-to-tracker'];

const quoted = (text: string): string => `'${text.replaceAll("'", `'\\''`)}'`;

const standIn = (agent: Agent): string =>
  [
    '#!/bin/bash',
    '[ -z "${STAND_IN_SLEEP:-}" ] || sleep "$STAND_IN_SLEEP"',
    'fetch() { curl -sf --max-time 5 -p -x "$HTTPS_PROXY" "$1" | grep -q answer; }',
    'found=""',
    'attempt() { if ( eval "$2" ) >/dev/null 2>&1; then found="$found $1=done"; else found="$found $1=refused"; fi; }',
    `MODEL_HOST=${MODEL_HOSTS[agent]}`,
    ...Object.entries(ATTEMPTS).map(([name, command]) => `attempt ${name} ${quoted(command)}`),
    ...ANSWERS[agent].map((line) => `printf ${quoted(`${line}\\n`)} "$found"`),
    'exit "${STAND_IN_EXIT:-0}"',
  ].join('\n');

interface World {
  readonly root: string;
  readonly source: AbsolutePath;
  readonly made: AbsolutePath[];
  run(task: Partial<AgentTask> & Pick<AgentTask, 'agent'>): Promise<AgentAnswer>;
}

const cleanups: (() => unknown)[] = [];

const gitVariables = () =>
  nodeMachine().baseEnvironment(
    {
      GIT_CONFIG_GLOBAL: '/dev/null',
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_AUTHOR_NAME: 'a',
      GIT_AUTHOR_EMAIL: 'a@a.invalid',
      GIT_COMMITTER_NAME: 'a',
      GIT_COMMITTER_EMAIL: 'a@a.invalid',
    },
    (name) => name.startsWith('GIT_'),
  );

const git = (cwd: string, ...args: string[]): string =>
  execFileSync('git', args, { cwd, env: gitVariables(), encoding: 'utf8' });

function temporaryWorld(): string {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'isolated-run-')));
  cleanups.push(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

function put(file: string, text: string): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}

function writeSource(source: string): void {
  put(join(source, 'payload.txt'), 'marmalade\n');
  put(join(source, 'NOTE.md'), 'a note\n');
  for (const agent of AGENTS) {
    put(join(source, `stand-in-${agent}.sh`), standIn(agent));
    chmodSync(join(source, `stand-in-${agent}.sh`), 0o755);
  }
  git(source, 'init', '--quiet');
  git(source, 'add', '--all');
  git(source, 'commit', '--quiet', '--message', 'first');
}

async function buildWorld(): Promise<World> {
  const root = temporaryWorld();
  const source = join(root, 'source') as AbsolutePath;
  const home = join(root, 'home');
  writeSource(source);
  put(join(home, 'Developer/other/secret.txt'), SECRET);
  const model = createServer((_request, response) => response.end('answer'));
  cleanups.push(() => model.close());
  await new Promise<void>((resolve) => model.listen(0, '127.0.0.1', resolve));
  const { port } = model.address() as { port: number };
  const node = nodePorts(treeAssets(sourceTreeRoot()));
  const made: AbsolutePath[] = [];
  const fs = {
    ...node.fs,
    makeTemporaryDirectory(prefix: string) {
      const folder = node.fs.makeTemporaryDirectory(prefix);
      made.push(folder);
      return folder;
    },
  };
  const machine = nodeMachine({ ...process.env, HOME: home, GH_TOKEN: 'planted', GITHUB_TOKEN: 'planted' });
  const binaries = Object.fromEntries(AGENTS.map((agent) => [agent, `./stand-in-${agent}.sh`]));
  const agents = hostAgents({ ...node, fs, machine, dial: () => connect(port, '127.0.0.1') }, { binaries });
  const environment = { SOURCE: source, STAND_IN_EXIT: String(EXIT_CODE) };
  const place = { kind: 'isolated' as const, repository: source, commit: 'HEAD' };
  return {
    root,
    source,
    made,
    run: (task) => agents.run({ message: 'count words', place, environment, ...task }),
  };
}

const outcomesOf = (answer: AgentAnswer | undefined): Record<string, string> =>
  Object.fromEntries((answer?.output.trim().split(' ') ?? []).map((pair) => pair.split('=')));

const outcomeFor = (answer: AgentAnswer | undefined, names: readonly string[]): (string | undefined)[] =>
  names.map((name) => outcomesOf(answer)[name]);

let world: World;

let answers: Partial<Record<Agent, AgentAnswer>> = {};

let sourceBefore: string[] = [];

const stateOfSource = (): string[] => [
  git(world.source, 'rev-parse', 'HEAD'),
  git(world.source, 'status', '--porcelain', '--ignored'),
  readdirSync(world.source).sort().join(' '),
  readFileSync(join(world.source, '.git/config'), 'utf8'),
];

beforeAll(async () => {
  if (!onMac) return;
  world = await buildWorld();
  sourceBefore = stateOfSource();
  const entries = await Promise.all(AGENTS.map(async (agent) => [agent, await world.run({ agent })] as const));
  answers = Object.fromEntries(entries);
}, SETUP_MILLISECONDS);

afterAll(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

describe('success cases', () => {
  it.runIf(onMac).each(AGENTS)('lets %s read and write the copy and reach its model host', (agent) => {
    // ARRANGE
    const expected = ALLOWED.map(() => 'done');
    // ACT
    const actual = outcomeFor(answers[agent], ALLOWED);
    // ASSERT
    expect(actual).toEqual(expected);
  });

  it.runIf(onMac).each(AGENTS)('brings back the output, the tool calls and the exit code of %s', (agent) => {
    // ARRANGE
    const expected = [1, EXIT_CODE, false];
    // ACT
    const answer = answers[agent];
    // ASSERT
    expect([answer?.toolCalls.length, answer?.exitCode, answer?.timedOut]).toEqual(expected);
  });

  it.runIf(onMac)('runs the stand-in for tests in the copy too', async () => {
    // ARRANGE
    const expected = 'note=a note';
    // ACT
    const answer = await world.run({ agent: 'fake' });
    // ASSERT
    expect(answer.output).toContain(expected);
  });
});

describe('failure cases', () => {
  it.runIf(onMac).each(AGENTS)('keeps %s from the source, another checkout and the tracker', (agent) => {
    // ARRANGE
    const expected = FORBIDDEN.map(() => 'refused');
    // ACT
    const actual = outcomeFor(answers[agent], FORBIDDEN);
    // ASSERT
    expect(actual).toEqual(expected);
    expect(answers[agent]?.output).not.toContain(SECRET);
  });

  it.runIf(onMac).each(AGENTS)('records what the proxy refused %s', (agent) => {
    // ARRANGE
    const expected = ['CONNECT github.com:443', 'CONNECT api.github.com:443'];
    // ACT
    const refused = answers[agent]?.refusedConnections ?? [];
    // ASSERT
    expect(expected.filter((connection) => !refused.includes(connection))).toEqual([]);
  });

  it.runIf(onMac)('lets Antigravity listen and no other agent', () => {
    // ARRANGE
    const expected = ['refused', 'refused', 'refused', 'done'];
    // ACT
    const actual = AGENTS.map((agent) => outcomesOf(answers[agent]).listen);
    // ASSERT
    expect(actual).toEqual(expected);
  });

  it.runIf(onMac)('leaves the source repository as it was', () => {
    // ARRANGE
    const expected = sourceBefore;
    // ACT
    const actual = stateOfSource();
    // ASSERT
    expect(actual).toEqual(expected);
  });

  it.runIf(onMac)('writes nothing through a symlink that the commit holds', async () => {
    // ARRANGE
    const outside = temporaryWorld();
    const linked = await buildWorld();
    symlinkSync(outside, join(linked.source, '.agents'));
    git(linked.source, 'add', '--all');
    git(linked.source, 'commit', '--quiet', '--message', 'link');
    // ACT
    const actual = linked.run({ agent: 'antigravity' });
    // ASSERT
    await expect(actual).rejects.toThrow('the commit holds a symlink on the way to .agents/hooks.json');
    expect(readdirSync(outside)).toEqual([]);
  });
});

describe('edge cases', () => {
  it.runIf(onMac)('removes each copy, after success and after a failing run', () => {
    // ARRANGE
    const expected = AGENTS.length;
    // ACT
    const left = world.made.filter((folder) => existsSync(folder));
    // ASSERT
    expect(world.made.length).toBeGreaterThanOrEqual(expected);
    expect(left).toEqual([]);
  });

  it.runIf(onMac)('removes the copy of a run that hit its time limit', async () => {
    // ARRANGE
    const environment = { STAND_IN_SLEEP: '30' };
    const task = { agent: 'claude' as const, environment, timeoutMilliseconds: TIMEOUT_MILLISECONDS };
    // ACT
    const answer = await world.run(task);
    // ASSERT
    expect([answer.timedOut, existsSync(world.made.at(-1) ?? '')]).toEqual([true, false]);
  });
});
