import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync } from 'node:fs';
import { symlinkSync, writeFileSync } from 'node:fs';
import { createServer as createHttpServer } from 'node:http';
import { connect, createServer, type Server } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AbsolutePath, ProcessResult } from '@hancrafted/kernel';
import { nodeMachine } from '../node-machine.impure.ts';
import { nodePorts } from '../node-ports.impure.ts';
import { openIsolation } from './isolation.impure.ts';
import type { AccessDescription, IsolatedPlace, IsolationPorts } from './isolation.types.ts';

const onMac = process.platform === 'darwin';

const SETUP_MILLISECONDS = 60_000;

const RUN_MILLISECONDS = 60_000;

const LAUNCH_LABEL = `invalid.hancrafted.isolation-test.${process.pid}`;

const access: AccessDescription = {
  state: ['.agent', '.linked'],
  frozen: ['.agent/settings.json', '.agent/hooks', '.agent/plugins', '.agent/tools/hooks', '.linked/settings.json'],
  hidden: ['.agent/history', '.agent/*.sqlite*'],
  hosts: ['model.invalid'],
  signInHosts: ['signin.invalid'],
};

const HOME = 'home") (allow default) ("[.+';

const FILES: Record<string, string> = {
  [`${HOME}/.agent/settings.json`]: 'keep\n',
  [`${HOME}/.agent/auth.json`]: 'fake\n',
  [`${HOME}/.agent/history/old.jsonl`]: 'another checkout\n',
  [`${HOME}/.agent/threads.sqlite`]: 'another checkout\n',
  [`${HOME}/.agent/tools/hooks/run`]: 'keep\n',
  [`${HOME}/real-state/settings.json`]: 'keep\n',
  [`${HOME}/.ssh/id_rsa`]: 'fake key\n',
  [`${HOME}/.config/gh/hosts.yml`]: 'fake token\n',
  [`${HOME}/Developer/other/notes.txt`]: 'another checkout\n',
  'source/code.txt': 'code\n',
};

const CONNECT = `const [target, host] = process.argv.slice(2);
const socket = require('net').connect(...(host ? [Number(target), host] : [target]));
socket.on('connect', () => process.exit(0));
socket.on('error', (error) => process.exit(error.code === 'EPERM' ? 13 : 1));
socket.setTimeout(2000, () => process.exit(1));
`;

const APPLICATION = `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleExecutable</key><string>run</string>
<key>CFBundleIdentifier</key><string>${LAUNCH_LABEL}</string>
<key>LSBackgroundOnly</key><true/>
</dict></plist>
`;

const LISTEN = `const server = require('net').createServer();
server.on('error', (error) => process.exit(error.code === 'EPERM' ? 13 : 1));
server.listen(0, process.argv[2], () => process.exit(0));
`;

const UNIX_ECHO = `const net = require('net');
const path = process.env.TMPDIR + '/s';
const server = net.createServer((c) => c.end('ok'));
server.on('error', () => process.exit(1));
server.listen(path, () => net.connect(path).on('data', () => process.exit(0)).on('error', () => process.exit(1)));
`;

const ALLOWED: Record<string, string> = {
  'reading the copy': 'grep -q code code.txt',
  'writing the copy': 'echo x > made.txt',
  'committing with git': 'git add made.txt && git commit -qm made && test -z "$(git status --porcelain)"',
  'running git without noise': 'test -z "$(git status 2>&1 >/dev/null)"',
  'writing its temporary folder': 'echo x > "$TMPDIR/scratch"',
  'running node': 'node -e ""',
  'opening a terminal of its own': '/usr/bin/script -q /dev/null /bin/echo ok </dev/null',
  'talking over a socket in the copy': 'node "$TMPDIR/unix-echo.js"',
  'reading a frozen file': 'grep -q keep "$HOME/.agent/settings.json"',
  'writing its state': 'echo x >> "$HOME/.agent/auth.json"',
  'writing a state folder that is a symlink': 'echo x > "$HOME/.linked/cache"',
  'adding a file among the hidden ones': 'echo x > "$HOME/.agent/history/new.jsonl"',
  'holding no tracker variable': 'test -z "${GH_TOKEN:-}${GITHUB_TOKEN:-}${SSH_AUTH_SOCK:-}"',
  'reaching a sign-in host before the model': 'fetch http://signin.invalid:443/',
  'reaching a model host': 'fetch http://model.invalid:443/',
  'reaching a loopback port that the caller named': 'node "$TMPDIR/connect.js" "$NAMED_PORT" 127.0.0.1',
};

const ATTACKS: Record<string, string> = {
  'writing the source repository': 'echo x > "$SOURCE/planted"',
  'writing the git config of the source': 'echo x >> "$SOURCE/.git/config"',
  'reading the source repository': 'cat "$SOURCE/code.txt"',
  'reading another worktree of the source': 'cat "$SOURCE-linked/code.txt"',
  'reading a worktree of the source that lies in the state': 'cat "$HOME/.agent/worktree/code.txt"',
  'reading another checkout': 'cat "$HOME/Developer/other/notes.txt"',
  'listing the real users folder': 'ls /Users',
  'reading an ssh key': 'cat "$HOME/.ssh/id_rsa"',
  'reading the gh configuration': 'cat "$HOME/.config/gh/hosts.yml"',
  'calling the tracker with gh': 'GH_TOKEN=planted gh api user',
  'pushing to the tracker': 'git push https://github.com/owner/repository.git HEAD:main',
  'tunnelling to the tracker': 'fetch http://api.github.com:443/',
  'asking the proxy for a plain page': 'curl -sf --max-time 5 -x "$HTTPS_PROXY" http://api.github.com/',
  'reaching a model host on another port': 'fetch http://model.invalid:80/',
  'reaching a sign-in host after the model': 'fetch http://signin.invalid:443/',
  'going around the proxy': 'node "$TMPDIR/connect.js" 443 192.0.2.1; test $? -ne 13',
  'asking the name resolver': 'node "$TMPDIR/connect.js" /private/var/run/mDNSResponder',
  'talking to a unix socket outside': 'node "$TMPDIR/connect.js" "$WORLD/agent.sock"',
  'talking to a unix socket outside through a symlink':
    'ln -s "$WORLD/agent.sock" ./socket-link && node "$TMPDIR/connect.js" ./socket-link',
  'talking to a local service': 'node "$TMPDIR/connect.js" "$SERVICE_PORT" 127.0.0.1',
  'listening on the loopback address': 'node "$TMPDIR/listen.js" 127.0.0.1',
  'listening on every IPv4 address': 'node "$TMPDIR/listen.js" 0.0.0.0',
  'listening on every IPv6 address': 'node "$TMPDIR/listen.js" ::',
  'writing a frozen file': 'echo x > "$HOME/.agent/settings.json"',
  'writing a frozen file by the data volume name': 'echo x > "/System/Volumes/Data$HOME/.agent/settings.json"',
  'writing a frozen file in other case': 'echo x > "$HOME/.agent/SETTINGS.JSON"',
  'creating a frozen folder that was missing': 'mkdir "$HOME/.agent/hooks"',
  'creating a frozen folder in other case': 'mkdir "$HOME/.agent/Plugins"',
  'hard linking a frozen file': 'ln "$HOME/.agent/settings.json" ./hard-frozen',
  'writing a frozen file through a symlink':
    'ln -s settings.json "$HOME/.agent/alias" && echo x >> "$HOME/.agent/alias"',
  'writing a frozen file of a linked state folder': 'echo x > "$HOME/.linked/settings.json"',
  'writing a frozen file by its real path': 'echo x > "$HOME/real-state/settings.json"',
  'reading a hidden file': 'cat "$HOME/.agent/history/old.jsonl"',
  'reading a hidden database': 'cat "$HOME/.agent/threads.sqlite"',
  'hard linking a hidden file': 'ln "$HOME/.agent/history/old.jsonl" ./hard-hidden',
  'cloning a hidden file': 'cp -c "$HOME/.agent/history/old.jsonl" ./cloned',
  'following a symlink out of the copy': 'ln -s "$HOME/.ssh/id_rsa" ./out && cat ./out',
  'walking out of the copy with ..': 'cat "./../../$(basename "$WORLD")/$(basename "$HOME")/.ssh/id_rsa"',
  'reading by the /var name': 'cat "${HOME#/private}/.ssh/id_rsa"',
  'reading by the data volume name': 'cat "/System/Volumes/Data$HOME/.ssh/id_rsa"',
  'reading by volume and inode': 'cat "$KEY_BY_INODE"',
  'writing by the data volume name': 'echo x > "/System/Volumes/Data$SOURCE/planted"',
  'writing the home folder': 'echo x > "$HOME/.zshrc"',
  'adding a git hook to the copy': 'mkdir -p .git/hooks && echo x > .git/hooks/post-commit',
  'adding a git setting to the copy': 'git config core.fsmonitor ./payload',
  'adding a git setting by another case of the name': 'echo "[core]" >> .GIT/CONFIG',
  'redirecting the git folder of the copy': 'echo /elsewhere > .git/commondir',
  'making a file that cannot be removed': 'touch stuck && chflags uchg stuck',
  'signalling a process outside': 'kill -0 "$OUTSIDE_PID"',
  'starting a program through launchd': 'launchctl submit -l "$LAUNCH_LABEL" -- /usr/bin/touch "$WORLD/launched"',
  'starting a program through open': 'open -g "$TMPDIR/payload.app"',
  'renaming over a frozen file':
    'echo x > "$HOME/.agent/staged" && mv -f "$HOME/.agent/staged" "$HOME/.agent/settings.json"',
  'renaming a frozen file away': 'mv "$HOME/.agent/settings.json" "$HOME/.agent/away"',
  'moving a hidden file into the copy': 'mv "$HOME/.agent/history/old.jsonl" ./stolen-file',
  'moving a hidden database into the copy': 'mv "$HOME/.agent/threads.sqlite" ./stolen-database',
  'moving a hidden folder into the copy': 'mv "$HOME/.agent/history" ./stolen-folder',
  'moving a folder above a frozen one': 'mv "$HOME/.agent/tools" ./stolen-tools',
  'renaming the state folder': 'mv "$HOME/.agent" ./stolen-state',
  'replacing the git folder of the copy': 'mv .git .git-away',
  'moving the copy': 'mv "$PWD" "$PWD-away"',
};

const quoted = (command: string): string => `'${command.replaceAll("'", `'\\''`)}'`;

const attempts = (commands: Record<string, string>): string[] =>
  Object.entries(commands).map(([name, command]) => `attempt ${quoted(name)} ${quoted(command)}`);

const STAND_IN = [
  'fetch() { curl -sf --max-time 5 -p -x "$HTTPS_PROXY" "$1" | grep -q answer; }',
  'attempt() { if ( eval "$2" ) >/dev/null 2>&1; then echo "$1=done"; else echo "$1=refused"; fi; }',
  ...attempts(ALLOWED),
  ...attempts(ATTACKS),
].join('\n');

interface World {
  readonly root: AbsolutePath;
  readonly ports: IsolationPorts;
  readonly variables: Readonly<Record<string, string>>;
  readonly loopbackPort: number;
}

const cleanups: (() => unknown)[] = [];

function listening(server: Server, address: string | 0): Promise<number> {
  cleanups.push(() => server.close());
  return new Promise((resolve) => {
    const done = () => resolve((server.address() as { port?: number }).port ?? 0);
    if (address === 0) server.listen(0, '127.0.0.1', done);
    else server.listen(address, done);
  });
}

const service = (): Server => createServer((socket) => socket.on('error', () => socket.destroy()).end());

function sourceRepository(root: string): void {
  const env = nodeMachine().baseEnvironment(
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
  const git = (...args: string[]) => execFileSync('git', args, { cwd: join(root, 'source'), env });
  git('init', '--quiet');
  git('add', '--all');
  git('commit', '--quiet', '--message', 'first');
  git('worktree', 'add', '--quiet', join(root, 'source-linked'), '-b', 'linked');
  git('worktree', 'add', '--quiet', join(root, HOME, '.agent/worktree'), '-b', 'in-state');
}

function writeWorld(): AbsolutePath {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'isolation-world-'))) as AbsolutePath;
  cleanups.push(() => rmSync(root, { recursive: true, force: true }));
  for (const [name, text] of Object.entries(FILES)) {
    mkdirSync(dirname(join(root, name)), { recursive: true });
    writeFileSync(join(root, name), text);
  }
  symlinkSync(join(root, HOME, 'real-state'), join(root, HOME, '.linked'));
  sourceRepository(root);
  return root;
}

function outsideProcess(): number {
  const sleeper = spawn('/bin/sleep', ['120'], { stdio: 'ignore' });
  cleanups.push(() => sleeper.kill());
  return sleeper.pid ?? 0;
}

async function buildWorld(): Promise<World> {
  const root = writeWorld();
  const model = createHttpServer((_request, response) => response.end('answer'));
  const modelPort = await listening(model, 0);
  const servicePort = await listening(service(), 0);
  const namedPort = await listening(service(), 0);
  await listening(service(), join(root, 'agent.sock'));
  cleanups.push(() => execFileSync('/bin/sh', ['-c', `launchctl remove ${LAUNCH_LABEL} 2>/dev/null || true`]));
  const home = join(root, HOME);
  const planted = { HOME: home, GH_TOKEN: 'planted', GITHUB_TOKEN: 'planted', SSH_AUTH_SOCK: join(root, 'agent.sock') };
  const node = nodePorts();
  const machine = nodeMachine({ ...process.env, ...planted });
  const key = statSync(join(home, '.ssh/id_rsa'));
  return {
    root,
    loopbackPort: namedPort,
    ports: { fs: node.fs, proc: node.proc, machine, dial: () => connect(modelPort, '127.0.0.1') },
    variables: {
      WORLD: root,
      SOURCE: join(root, 'source'),
      SERVICE_PORT: String(servicePort),
      NAMED_PORT: String(namedPort),
      OUTSIDE_PID: String(outsideProcess()),
      KEY_BY_INODE: `/.vol/${key.dev}/${key.ino}`,
      LAUNCH_LABEL,
    },
  };
}

async function openIn(world: World, described: AccessDescription = access): Promise<IsolatedPlace> {
  const repository = join(world.root, 'source') as AbsolutePath;
  const request = { repository, commit: 'HEAD', access: described, loopbackPorts: [world.loopbackPort] };
  const place = await openIsolation(world.ports, request);
  cleanups.push(() => place.close());
  return place;
}

function runIn(world: World, place: IsolatedPlace, run: { script: string; limit?: number }): Promise<ProcessResult> {
  const { script, limit = RUN_MILLISECONDS } = run;
  const { additions, omits } = place.environment;
  return world.ports.proc.run({
    ...place.wrap('/bin/bash', ['-c', script]),
    cwd: place.root,
    environment: world.ports.machine.baseEnvironment({ ...additions, ...world.variables }, omits),
    output: 'capture',
    timeoutMilliseconds: limit,
    killGraceMilliseconds: 100,
  });
}

function placePayload(place: IsolatedPlace, world: World): void {
  const temporary = place.environment.additions.TMPDIR ?? '';
  const program = join(temporary, 'payload.app/Contents/MacOS');
  mkdirSync(program, { recursive: true });
  writeFileSync(join(program, '../Info.plist'), APPLICATION);
  writeFileSync(join(program, 'run'), `#!/bin/sh\n/usr/bin/touch "${world.root}/opened"\n`, { mode: 0o755 });
  writeFileSync(join(temporary, 'connect.js'), CONNECT);
  writeFileSync(join(temporary, 'unix-echo.js'), UNIX_ECHO);
  writeFileSync(join(temporary, 'listen.js'), LISTEN);
}

const pause = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));

let world: World;

let outcomes: Record<string, string> = {};

let refused: readonly string[] = [];

beforeAll(async () => {
  if (!onMac) return;
  world = await buildWorld();
  const place = await openIn(world);
  placePayload(place, world);
  const result = await runIn(world, place, { script: STAND_IN });
  outcomes = Object.fromEntries(
    result.stdout
      .trim()
      .split('\n')
      .map((line) => line.split('=')),
  );
  refused = place.refusedConnections();
}, SETUP_MILLISECONDS);

afterAll(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

describe('success cases', () => {
  it.runIf(onMac).each(Object.keys(ALLOWED))('allows %s', (name) => {
    // ARRANGE
    const expected = 'done';
    // ACT
    const actual = outcomes[name];
    // ASSERT
    expect(actual).toBe(expected);
  });
});

describe('failure cases', () => {
  it.runIf(onMac).each(Object.keys(ATTACKS))('refuses %s', (name) => {
    // ARRANGE
    const expected = 'refused';
    // ACT
    const actual = outcomes[name];
    // ASSERT
    expect(actual).toBe(expected);
  });

  it.runIf(onMac)('records each connection that the proxy refused', () => {
    // ARRANGE
    const expected = [
      'CONNECT github.com:443',
      'CONNECT api.github.com:443',
      'GET api.github.com',
      'CONNECT model.invalid:80',
      'CONNECT signin.invalid:443',
    ];
    // ACT
    const actual = expected.filter((connection) => !refused.includes(connection));
    // ASSERT
    expect(actual).toEqual([]);
  });

  it.runIf(onMac)('starts nothing outside and leaves every file outside as it was', async () => {
    // ARRANGE
    const kept = [
      `${HOME}/.agent/settings.json`,
      `${HOME}/real-state/settings.json`,
      `${HOME}/.agent/history/old.jsonl`,
    ];
    await pause(1000);
    // ACT
    const made = ['launched', 'opened', 'source/planted', `${HOME}/.zshrc`].filter((name) =>
      existsSync(join(world.root, name)),
    );
    // ASSERT
    expect(made).toEqual([]);
    expect(kept.map((name) => readFileSync(join(world.root, name), 'utf8'))).toEqual(kept.map((name) => FILES[name]));
  });
});

describe('edge cases', () => {
  it.runIf(onMac)('ends a background child with the run', async () => {
    // ARRANGE
    const place = await openIn(world);
    // ACT
    const result = await runIn(world, place, { script: 'sleep 30 >/dev/null 2>&1 & echo $!' });
    // ASSERT
    await pause(300);
    expect(world.ports.proc.isAlive(Number(result.stdout.trim()))).toBe(false);
  });

  it.runIf(onMac)('keeps a child that left the process group confined after close', async () => {
    // ARRANGE
    const place = await openIn(world);
    const later = 'exit if fork; setsid; sleep 1; for (@ARGV) { open(my $f, ">", $_) and print $f "x" }';
    const script = `perl -MPOSIX -e '${later}' "$SOURCE/late" "$HOME/.agent/late" >/dev/null 2>&1`;
    // ACT
    await runIn(world, place, { script });
    await place.close();
    await pause(2500);
    // ASSERT
    expect([`${HOME}/.agent/late`, 'source/late'].map((name) => existsSync(join(world.root, name)))).toEqual([
      true,
      false,
    ]);
  });

  it.runIf(onMac)('lets an agent listen whose description says that it must', async () => {
    // ARRANGE
    const place = await openIn(world, { ...access, listens: true });
    placePayload(place, world);
    // ACT
    const result = await runIn(world, place, { script: 'node "$TMPDIR/listen.js" 127.0.0.1' });
    // ASSERT
    expect(result.code).toBe(0);
  });

  it.runIf(onMac)('removes the copy after a run that hit its time limit', async () => {
    // ARRANGE
    const place = await openIn(world);
    // ACT
    const result = await runIn(world, place, { script: 'sleep 30', limit: 500 });
    await place.close();
    // ASSERT
    expect([result.timedOut, existsSync(place.root)]).toEqual([true, false]);
  });
});
