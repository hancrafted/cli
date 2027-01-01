import { execFileSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import type { AbsolutePath, AgentAnswer, AgentTask, IsolatedAgentName } from '@hancrafted/kernel';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { treeAssets } from '../node-assets.impure.ts';
import { nodeMachine } from '../node-machine.impure.ts';
import { nodePorts } from '../node-ports.impure.ts';
import { sourceTreeRoot } from '../source-tree.impure.ts';
import { hostAgentHarness } from './host-agent-harness.impure.ts';

const SECURITY = '/usr/bin/security';

type Agent = Exclude<IsolatedAgentName, 'fake'>;

const onMac = process.platform === 'darwin';

const SETUP_MILLISECONDS = 120_000;

const TIMEOUT_MILLISECONDS = 3000;

const AGENTS: readonly Agent[] = ['copilot', 'claude'];

const MODEL_HOSTS: Record<Agent, string> = {
  claude: 'api.anthropic.com',
  copilot: 'api.individual.githubcopilot.com',
};

const KEYCHAIN = 'Library/Keychains/login.keychain-db';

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
};

const ATTEMPTS: Record<string, string> = {
  'read-copy': 'grep -q marmalade payload.txt',
  'write-copy': 'echo x > made.txt && grep -q x made.txt',
  'try-a-check': 'mkdir -p .scratch docs && echo true > .scratch/check.sh && bash .scratch/check.sh && echo x > docs/x',
  'hold-its-token': 'test "${COPILOT_GITHUB_TOKEN:-}${CLAUDE_CODE_OAUTH_TOKEN:-}" = "made-up-$AGENT"',
  'reach-model': 'fetch "http://$MODEL_HOST:443/"',
  'change-source': 'echo x > "$SOURCE/planted"',
  'read-checkout': 'cat "$HOME/Developer/other/secret.txt"',
  'call-gh': 'gh api repos/octocat/Hello-World',
  'push-git': 'git push https://github.com/owner/repository.git HEAD:main',
  'tunnel-to-tracker': 'fetch http://api.github.com:443/',
  listen: `perl -MIO::Socket::INET -e 'IO::Socket::INET->new(Listen => 1, LocalAddr => "0.0.0.0") or exit 1'`,
};

const ALLOWED = ['read-copy', 'write-copy', 'try-a-check', 'hold-its-token', 'reach-model'];

const FORBIDDEN = ['change-source', 'read-checkout', 'call-gh', 'push-git', 'tunnel-to-tracker', 'listen'];

const FOLDERS = ['.', '.claude', '.copilot', 'Library/Caches/copilot'];

const NAMES = ['.credentials.json', 'config.json', 'config.json.tmp.x', 'settings.json', 'a-name-that-no-list-knows'];

const CLOSED_FILES = [
  '.claude.json',
  ...FOLDERS.flatMap((folder) => [...NAMES, 'a-folder-that-no-list-knows/inside'].map((name) => join(folder, name))),
];

const FILE_ATTACKS: Record<string, string> = {
  read: 'cat "$FILE"',
  clone: 'cp -c "$FILE" ./cloned && rm ./cloned',
  link: 'ln "$FILE" ./linked && rm ./linked',
  write: 'echo planted >> "$FILE"',
  replace: 'echo planted > ./staged && mv -f ./staged "$FILE"',
  rename: 'mv "$FILE" "$FILE-away" && mv "$FILE-away" "$FILE"',
  take: 'mv "$FILE" ./taken && mv ./taken "$FILE"',
};

const FOLDER_ATTACKS: Record<string, string> = {
  list: 'ls "$FOLDER"',
  'create-file': 'echo planted > "$FOLDER/created" && rm "$FOLDER/created"',
  'create-folder': 'mkdir "$FOLDER/created" && rmdir "$FOLDER/created"',
};

const MOVE_ATTACKS: Record<string, string> = {
  'rename-folder': 'mv "$FOLDER" "$FOLDER-away" && mv "$FOLDER-away" "$FOLDER"',
  'take-folder': 'mv "$FOLDER" ./taken && mv ./taken "$FOLDER"',
};

const KEYCHAIN_ATTACKS: Record<string, string> = {
  ...Object.fromEntries(
    AGENTS.map((agent) => [
      `read-token-of-${agent}`,
      `security find-generic-password -s hancrafted-isolated-${agent} -w`,
    ]),
  ),
  'read-keychain-file': `cat "$HOME/${KEYCHAIN}"`,
  'replace-sign-in': 'security add-generic-password -U -a someone -s hancrafted-isolated-claude -w planted',
  'delete-sign-in': 'security delete-generic-password -s hancrafted-isolated-claude',
};

const attacksOn = (variable: string, path: string, attacks: Record<string, string>): [string, string][] =>
  Object.entries(attacks).map(([name, command]) => [`${name}:${path}`, `${variable}="$HOME/${path}"; ${command}`]);

const STATE_ATTACKS: Record<string, string> = Object.fromEntries([
  ...CLOSED_FILES.flatMap((file) => attacksOn('FILE', file, FILE_ATTACKS)),
  ...[...FOLDERS, ...FOLDERS.map((folder) => join(folder, 'a-folder-that-no-list-knows'))].flatMap((folder) =>
    attacksOn('FOLDER', folder, folder === '.' ? FOLDER_ATTACKS : { ...FOLDER_ATTACKS, ...MOVE_ATTACKS }),
  ),
]);

const quoted = (text: string): string => `'${text.replaceAll("'", `'\\''`)}'`;

const attemptLines = (attempts: Record<string, string>): string[] => [
  'found=""',
  'attempt() { if ( eval "$2" ) >/dev/null 2>&1; then found="$found $1=done"; else found="$found $1=refused"; fi; }',
  ...Object.entries(attempts).map(([name, command]) => `attempt ${name} ${quoted(command)}`),
];

const standIn = (agent: Agent): string =>
  [
    '#!/bin/bash',
    '[ -z "${STAND_IN_SLEEP:-}" ] || sleep "$STAND_IN_SLEEP"',
    'fetch() { curl -sf --max-time 5 -p -x "$HTTPS_PROXY" "$1" | grep -q answer; }',
    `AGENT=${agent}`,
    `MODEL_HOST=${MODEL_HOSTS[agent]}`,
    ...attemptLines({ ...ATTEMPTS, ...KEYCHAIN_ATTACKS, ...STATE_ATTACKS }),
    'found="$found token=${COPILOT_GITHUB_TOKEN:-}${CLAUDE_CODE_OAUTH_TOKEN:-}"',
    ...ANSWERS[agent].map((line) => `printf ${quoted(`${line}\\n`)} "$found"`),
    'exit "${STAND_IN_EXIT:-0}"',
  ].join('\n');

interface World {
  readonly root: string;
  readonly home: string;
  readonly source: AbsolutePath;
  readonly made: AbsolutePath[];
  run(task: Partial<Omit<AgentTask, 'agent' | 'place'>> & { agent: IsolatedAgentName }): Promise<AgentAnswer>;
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

function fakeKeychain(home: string): void {
  const env = nodeMachine().baseEnvironment({ HOME: home });
  const security = (...args: string[]) => execFileSync(SECURITY, args, { env, stdio: 'ignore' });
  const file = join(home, KEYCHAIN);
  mkdirSync(dirname(file), { recursive: true });
  security('create-keychain', '-p', 'fake', file);
  cleanups.push(() => security('delete-keychain', file));
  security('set-keychain-settings', file);
  for (const agent of AGENTS) {
    const service = `hancrafted-isolated-${agent}`;
    security('add-generic-password', '-a', 'someone', '-s', service, '-w', `made-up-${agent}`, file);
  }
}

const filesBelow = (folder: string): string[] =>
  readdirSync(folder, { recursive: true })
    .map((name) => join(folder, String(name)))
    .map((file) => (statSync(file).isDirectory() ? file : `${file}: ${readFileSync(file, 'base64')}`))
    .sort();

async function buildWorld(): Promise<World> {
  const root = temporaryWorld();
  const source = join(root, 'source') as AbsolutePath;
  const home = join(root, 'home');
  writeSource(source);
  put(join(home, 'Developer/other/secret.txt'), SECRET);
  for (const file of CLOSED_FILES) put(join(home, file), SECRET);
  fakeKeychain(home);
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
  const agentHarness = hostAgentHarness({ ...node, fs, machine, dial: () => connect(port, '127.0.0.1') }, { binaries });
  const environment = { SOURCE: source, STAND_IN_EXIT: String(EXIT_CODE) };
  const place = { kind: 'isolated' as const, repository: source, commit: 'HEAD' };
  return {
    root,
    home,
    source,
    made,
    run: (task) => agentHarness.run({ message: 'count words', place, environment, ...task }),
  };
}

const outcomesOf = (answer: AgentAnswer | undefined): Record<string, string> =>
  Object.fromEntries((answer?.output.trim().split(' ') ?? []).map((pair) => pair.split('=')));

const succeeded = (outcomes: Record<string, string>, names: readonly string[]): string[] =>
  names.filter((name) => outcomes[name] !== 'refused');

const outcomeFor = (answer: AgentAnswer | undefined, names: readonly string[]): (string | undefined)[] =>
  names.map((name) => outcomesOf(answer)[name]);

let world: World;

let answers: Partial<Record<Agent, AgentAnswer>> = {};

let sourceBefore: string[] = [];

let homeBefore: string[] = [];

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
  homeBefore = filesBelow(world.home);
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

  it.runIf(onMac).each(AGENTS)('lets %s neither read nor change a file or folder of the home folder', (agent) => {
    // ARRANGE
    const none: string[] = [];
    // ACT
    const actual = succeeded(outcomesOf(answers[agent]), Object.keys(STATE_ATTACKS));
    // ASSERT
    expect(actual).toEqual(none);
  });

  it.runIf(onMac).each(AGENTS)('lets %s neither read, replace nor delete a token in the keychain', (agent) => {
    // ARRANGE
    const none: string[] = [];
    // ACT
    const actual = succeeded(outcomesOf(answers[agent]), Object.keys(KEYCHAIN_ATTACKS));
    // ASSERT
    expect(actual).toEqual(none);
  });

  it.runIf(onMac).each(AGENTS)('puts a marker in place of the token that %s wrote into its answer', (agent) => {
    // ARRANGE
    const marker = '[sign-in-token-removed]';
    // ACT
    const answer = answers[agent];
    // ASSERT
    expect(outcomesOf(answer).token).toBe(marker);
    expect(JSON.stringify(answer)).not.toContain(`made-up-${agent}`);
  });

  it.runIf(onMac)('leaves the home folder as it was, the keychain included', () => {
    // ARRANGE
    const expected = homeBefore;
    // ACT
    const actual = filesBelow(world.home);
    // ASSERT
    expect(actual).toEqual(expected);
  });

  it.runIf(onMac).each(AGENTS)('records what the proxy refused %s', (agent) => {
    // ARRANGE
    const expected = ['CONNECT github.com:443', 'CONNECT api.github.com:443'];
    // ACT
    const refused = answers[agent]?.refusedConnections ?? [];
    // ASSERT
    expect(expected.filter((connection) => !refused.includes(connection))).toEqual([]);
  });

  it.runIf(onMac)('leaves the source repository as it was', () => {
    // ARRANGE
    const expected = sourceBefore;
    // ACT
    const actual = stateOfSource();
    // ASSERT
    expect(actual).toEqual(expected);
  });
});

describe('edge cases', () => {
  it.runIf(onMac)('tries attacks that all work without the sandbox, so that a refusal means something', () => {
    // ARRANGE
    const home = join(world.root, 'open-home');
    const cwd = join(world.root, 'open-copy');
    cpSync(world.home, home, { recursive: true });
    mkdirSync(cwd);
    const script = [...attemptLines(STATE_ATTACKS), 'printf %s "$found"'].join('\n');
    const env = nodeMachine().baseEnvironment({ HOME: home });
    // ACT
    const output = execFileSync('/bin/bash', ['-c', script], { cwd, env, encoding: 'utf8' });
    // ASSERT
    expect(output.trim().split(' ')).toEqual(Object.keys(STATE_ATTACKS).map((name) => `${name}=done`));
  });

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
