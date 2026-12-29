import path from 'node:path';
import type { AbsolutePath, AgentName, AgentTask, Fs, ProcessRequest, ProcessResult } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { memoryPorts } from '../memory-ports.impure.ts';
import { hostAgents } from './host-agents.impure.ts';

type Agent = Exclude<AgentName, 'fake'>;

const AGENTS: readonly Agent[] = ['claude', 'copilot', 'codex', 'antigravity'];

const BINARIES: Record<Agent, string> = { claude: 'claude', copilot: 'copilot', codex: 'codex', antigravity: 'agy' };

const SANDBOX_EXEC = '/usr/bin/sandbox-exec';

const HOME = '/home/someone';

const REPOSITORY = '/repository' as AbsolutePath;

const PLACE = { kind: 'isolated', repository: REPOSITORY, commit: 'HEAD' } as const;

const OUTSIDE = {
  HOME,
  PATH: '/usr/bin',
  GH_TOKEN: 'planted',
  GITHUB_TOKEN: 'planted',
  SSH_AUTH_SOCK: '/agent.sock',
  GIT_DIR: '/repository/.git',
  CLAUDECODE: '1',
  CLAUDE_CONFIG_DIR: '/elsewhere',
  CODEX_HOME: '/elsewhere',
  COPILOT_HOME: '/elsewhere',
  OTEL_EXPORTER_OTLP_ENDPOINT: 'http://elsewhere',
};

const ENDED: ProcessResult = { code: 0, stdout: '', stderr: '', milliseconds: 0 };

const LOOSENING = [
  '--dangerously-skip-permissions',
  '--allow-dangerously-skip-permissions',
  '--dangerously-bypass-approvals-and-sandbox',
  '--allow-all',
  '--allow-all-tools',
  '--allow-all-paths',
  '--allow-all-urls',
  '--yolo',
  '--trust-folder',
  'danger-full-access',
  'bypassPermissions',
];

interface Ran {
  readonly request: ProcessRequest;
  readonly profile: string;
  readonly command: string;
  readonly args: readonly string[];
}

interface Setup {
  readonly platform?: string;
  readonly result?: ProcessResult | Error;
  readonly linkedInCopy?: string;
}

function linkInto(fs: Fs, root: AbsolutePath, relative: string): void {
  const link = path.join(root, relative) as AbsolutePath;
  fs.makeDirectory(path.dirname(link) as AbsolutePath, false);
  fs.link(`${HOME}/.zshrc`, link);
}

function answerTo(request: ProcessRequest): ProcessResult {
  if (request.command !== 'git') return ENDED;
  if (request.args.includes('--git-common-dir')) return { ...ENDED, stdout: `${REPOSITORY}/.git\n` };
  if (request.args[0] === 'worktree') return { ...ENDED, stdout: `worktree ${REPOSITORY}\n` };
  return { ...ENDED, stdout: 'abc\n' };
}

function world({ platform = 'darwin', result = ENDED, linkedInCopy }: Setup = {}) {
  const launches: ProcessRequest[] = [];
  const ports = memoryPorts({
    platform,
    variables: OUTSIDE,
    respond: (request) => {
      if (request.command === 'tar' && linkedInCopy !== undefined) linkInto(ports.fs, request.cwd, linkedInCopy);
      if (request.command !== SANDBOX_EXEC) return answerTo(request);
      launches.push(request);
      if (result instanceof Error) throw result;
      return result;
    },
  });
  const launched = (): Ran => {
    const [request] = launches;
    if (request === undefined) throw new Error('nothing was launched');
    const [, profile = '', command = '', ...args] = request.args;
    return { request, profile, command, args };
  };
  return { ports, launches, launched, agents: hostAgents(ports) };
}

async function start(agent: Agent, task: Partial<AgentTask> = {}, setup: Setup = {}) {
  const made = world(setup);
  const answer = await made.agents.run({ agent, message: 'count words', place: PLACE, ...task });
  return { ...made, answer, ran: made.launched() };
}

const valueOf = (args: readonly string[], flag: string): string | undefined => {
  const at = args.indexOf(flag);
  return at === -1 ? undefined : args[at + 1];
};

const missing = (args: readonly string[], expected: readonly string[]): string[] =>
  expected.filter((flag) => !args.includes(flag));

describe('success cases', () => {
  it.each(AGENTS)('starts %s under sandbox-exec, in the copy', async (agent) => {
    // ARRANGE
    const expected = BINARIES[agent];
    // ACT
    const { ran } = await start(agent);
    // ASSERT
    expect([ran.request.command, ran.command]).toEqual([SANDBOX_EXEC, expected]);
    expect(ran.request.cwd).toMatch(/^\/tmp\/iso-\d+\/copy$/);
  });

  it('starts Claude with its folder permissions and no session, remote control, memory or MCP server', async () => {
    // ARRANGE
    const added = ['--no-session-persistence', '--strict-mcp-config', '--no-chrome'];
    // ACT
    const { ran } = await start('claude');
    // ASSERT
    expect(missing(ran.args, added)).toEqual([]);
    expect(valueOf(ran.args, '--permission-mode')).toBe('acceptEdits');
    expect(valueOf(ran.args, '--disallowedTools')).toContain('Bash(git push:*),');
    expect(valueOf(ran.args, '--disallowedTools')).toContain(',CronCreate,RemoteTrigger,WebSearch');
    expect(JSON.parse(valueOf(ran.args, '--settings') ?? '{}')).toEqual({
      disableRemoteControl: true,
      disableClaudeAiConnectors: true,
      autoMemoryEnabled: false,
      enableArtifact: false,
    });
    expect(ran.request.environment).toMatchObject({
      CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1',
      CLAUDE_CODE_DISABLE_CRON: '1',
      CLAUDE_CODE_DISABLE_OFFICIAL_MARKETPLACE_AUTOINSTALL: '1',
      CLAUDE_CODE_SKIP_PROMPT_HISTORY: '1',
      ENABLE_CLAUDEAI_MCP_SERVERS: 'false',
    });
  });

  it('starts Copilot with its folder permissions, no built-in MCP, sync or update, and no trusted folder', async () => {
    // ARRANGE
    const added = [
      '--disable-builtin-mcps',
      '--disable-client-telemetry',
      '--no-auto-update',
      '--no-remote',
      '--sync-session=off',
      '--deny-tool=shell(git push)',
    ];
    // ACT
    const { ran } = await start('copilot');
    // ASSERT
    expect(missing(ran.args, added)).toEqual([]);
    expect(ran.request.environment).toMatchObject({
      COPILOT_ALLOW_ALL: 'false',
      COPILOT_DISABLE_LOGIN_SHELL_ENV: '1',
      GITHUB_COPILOT_PROMPT_MODE_EXTENSIONS: 'false',
      GITHUB_COPILOT_PROMPT_MODE_REPO_HOOKS: 'false',
      GITHUB_COPILOT_PROMPT_MODE_WORKSPACE_MCP: 'false',
    });
  });

  it('starts Codex with its own sandbox, without daemon, remote plugins, history or update check', async () => {
    // ARRANGE
    const added = [
      '--no-daemon',
      '--no-read-memories',
      'remote_plugin',
      'shell_snapshot',
      'analytics.enabled=false',
      'check_for_update_on_startup=false',
      'feedback.enabled=false',
      'history.persistence="none"',
    ];
    // ACT
    const { ran } = await start('codex');
    // ASSERT
    expect(missing(ran.args, added)).toEqual([]);
    expect([valueOf(ran.args, '--sandbox'), ran.args.at(-1)]).toEqual(['workspace-write', 'count words']);
    expect(ran.args.indexOf('--no-daemon')).toBeLessThan(ran.args.indexOf('exec'));
  });

  it('starts Antigravity with its own sandbox, the hook that guards it, and no update or telemetry', async () => {
    // ARRANGE
    const made = world();
    // ACT
    await made.agents.run({ agent: 'antigravity', message: 'count words', place: PLACE });
    const { args, request } = made.launched();
    // ASSERT
    expect(args).toContain('--sandbox');
    expect(request.environment).toMatchObject({
      AGY_CLI_DISABLE_AUTO_UPDATE: 'true',
      ANTIGRAVITY_DISABLE_TELEMETRY: 'true',
    });
  });

  it.each(AGENTS)('gives %s the proxy, a temporary folder in the copy and no tracker variable', async (agent) => {
    // ARRANGE
    const absent = Object.keys(OUTSIDE).filter((name) => name !== 'HOME' && name !== 'PATH');
    // ACT
    const { ran } = await start(agent);
    const { environment, cwd } = ran.request;
    // ASSERT
    expect(absent.filter((name) => name in environment)).toEqual([]);
    expect(environment.HTTPS_PROXY).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    expect([environment.TMPDIR, environment.PATH]).toEqual([`${cwd}/.iso-tmp`, '/usr/bin']);
  });

  it('answers with the refused connections, which a folder run does not have', async () => {
    // ARRANGE
    const folder = { kind: 'folder' as const, root: '/w' as AbsolutePath };
    // ACT
    const isolated = await start('claude');
    const plain = await world().agents.run({ agent: 'claude', message: 'hi', place: folder });
    // ASSERT
    expect(isolated.answer.refusedConnections).toEqual([]);
    expect(plain).not.toHaveProperty('refusedConnections');
  });

  it('lets the agent reach the trace receiver and passes the trace variables on', async () => {
    // ARRANGE
    const trace = { traceparent: '00-a-b-01', receiverPort: 4318 };
    // ACT
    const { ran } = await start('claude', { trace });
    // ASSERT
    expect(ran.profile).toContain('(remote ip "localhost:4318")');
    expect(ran.request.environment.TRACEPARENT).toBe('00-a-b-01');
  });

  it('runs the stand-in for tests isolated too, with no state and no host', async () => {
    // ARRANGE
    const made = world();
    const ports = { ...made.ports, assets: { ...made.ports.assets, text: () => 'true' } };
    // ACT
    await hostAgents(ports).run({ agent: 'fake', message: 'hi', place: PLACE });
    const { command, profile } = made.launched();
    // ASSERT
    expect(command).toBe('bash');
    expect(profile).not.toContain('.claude');
    expect(profile).not.toContain('Keychains');
  });

  it('allows listening to Antigravity and to no other agent', async () => {
    // ARRANGE
    const rule = '(allow network-bind network-inbound (local ip';
    // ACT
    const runs = await Promise.all(AGENTS.map((agent) => start(agent)));
    // ASSERT
    expect(AGENTS.filter((_agent, index) => runs[index]?.ran.profile.includes(rule))).toEqual(['antigravity']);
  });
});

describe('failure cases', () => {
  it.each(AGENTS)('gives %s no argument that turns off its permissions or its own sandbox', async (agent) => {
    // ARRANGE
    const expected: string[] = [];
    // ACT
    const { ran } = await start(agent, { model: 'a-model', skill: 'refine' });
    // ASSERT
    expect(ran.args.filter((argument) => LOOSENING.includes(argument))).toEqual(expected);
  });

  it('refuses another platform before anything starts', async () => {
    // ARRANGE
    const made = world({ platform: 'linux' });
    // ACT
    const actual = made.agents.run({ agent: 'claude', message: 'hi', place: PLACE });
    // ASSERT
    await expect(actual).rejects.toThrow('cannot isolate an agent on linux');
    expect(made.ports.ran()).toEqual([]);
  });

  it('lets no caller put a tracker variable or another proxy into the environment', async () => {
    // ARRANGE
    const environment = { GH_TOKEN: 'mine', GIT_DIR: '/x', HTTPS_PROXY: 'http://other', TMPDIR: '/tmp', LEASE: 'kept' };
    // ACT
    const { ran } = await start('claude', { environment });
    // ASSERT
    expect([ran.request.environment.GH_TOKEN, ran.request.environment.GIT_DIR]).toEqual([undefined, undefined]);
    expect(ran.request.environment.HTTPS_PROXY).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    expect([ran.request.environment.TMPDIR, ran.request.environment.LEASE]).toEqual([
      `${ran.request.cwd}/.iso-tmp`,
      'kept',
    ]);
  });

  it.each(['.agents', '.agents/hooks.json'])(
    'writes nothing through a symlink that the commit holds at %s',
    async (at) => {
      // ARRANGE
      const made = world({ linkedInCopy: at });
      // ACT
      const actual = made.agents.run({ agent: 'antigravity', message: 'hi', place: PLACE });
      // ASSERT
      await expect(actual).rejects.toThrow('the commit holds a symlink on the way to .agents/hooks.json');
      expect([made.launches, made.ports.fs.kindOf('/home/someone/.zshrc' as AbsolutePath, false)]).toEqual([
        [],
        undefined,
      ]);
    },
  );
});

describe('edge cases', () => {
  it.each([
    ['success', ENDED],
    ['a failing run', { ...ENDED, code: 1 }],
    ['a timeout', { ...ENDED, code: null, timedOut: true }],
  ])('removes the copy after %s', async (_name, result) => {
    // ARRANGE
    const setup = { result };
    // ACT
    const { ran, ports } = await start('codex', {}, setup);
    // ASSERT
    expect(ports.fs.kindOf(ran.request.cwd, false)).toBeUndefined();
  });

  it('removes the copy when the start itself throws', async () => {
    // ARRANGE
    const made = world({ result: new Error('no such binary') });
    // ACT
    const actual = made.agents.run({ agent: 'copilot', message: 'hi', place: PLACE });
    // ASSERT
    await expect(actual).rejects.toThrow('no such binary');
    expect(made.ports.fs.kindOf(made.launched().request.cwd, false)).toBeUndefined();
  });
});
