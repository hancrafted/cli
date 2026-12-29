import type {
  AbsolutePath,
  AgentName,
  AgentTask,
  FsRead,
  IsolatedAgentName,
  ProcessRequest,
  ProcessResult,
} from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { memoryPorts } from '../memory-ports.impure.ts';
import { hostAgentHarness } from './host-agent-harness.impure.ts';

type Agent = Exclude<IsolatedAgentName, 'fake'>;

const AGENTS: readonly Agent[] = ['copilot', 'claude'];

const REFUSED: readonly Exclude<AgentName, IsolatedAgentName>[] = ['codex', 'antigravity'];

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
  readonly authType?: string;
  readonly result?: ProcessResult | Error;
}

const accountAnswer = (authType: string): string => {
  const result = { authType, host: 'https://github.com', login: 'octocat' };
  const text = JSON.stringify({ jsonrpc: '2.0', id: 1, result });
  return `Content-Length: ${text.length}\r\n\r\n${text}`;
};

function answerTo(request: ProcessRequest, authType: string): ProcessResult {
  if (request.args[0] === '--headless') return { ...ENDED, stdout: accountAnswer(authType) };
  if (request.command !== 'git') return ENDED;
  if (request.args.includes('--git-common-dir')) return { ...ENDED, stdout: `${REPOSITORY}/.git\n` };
  if (request.args[0] === 'worktree') return { ...ENDED, stdout: `worktree ${REPOSITORY}\n` };
  return { ...ENDED, stdout: 'abc\n' };
}

function world({ platform = 'darwin', result = ENDED, authType = 'user' }: Setup = {}) {
  const launches: ProcessRequest[] = [];
  const accountFiles: FsRead[] = [];
  const ports = memoryPorts({
    platform,
    variables: OUTSIDE,
    respond: (request) => {
      if (request.command !== SANDBOX_EXEC) return answerTo(request, authType);
      launches.push(request);
      accountFiles.push(ports.fs.read(`${request.environment.COPILOT_HOME}/config.json` as AbsolutePath));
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
  return { ports, launches, launched, accountFiles, agentHarness: hostAgentHarness(ports) };
}

type TaskDetails = Partial<Omit<AgentTask, 'agent' | 'place'>>;

async function start(agent: Agent, task: TaskDetails = {}, setup: Setup = {}) {
  const made = world(setup);
  const answer = await made.agentHarness.run({ agent, message: 'count words', place: PLACE, ...task });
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
    const expected = agent;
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

  it('tells Copilot in a folder of the copy which account is signed in, and asks from the source repository', async () => {
    // ARRANGE
    const account = { host: 'https://github.com', login: 'octocat' };
    // ACT
    const { ran, ports, accountFiles } = await start('copilot');
    const question = ports.ran().find((request) => request.args[0] === '--headless');
    const { COPILOT_HOME, COPILOT_CACHE_HOME, TMPDIR } = ran.request.environment;
    // ASSERT
    expect(accountFiles).toEqual([
      { kind: 'text', text: JSON.stringify({ loggedInUsers: [account], lastLoggedInUser: account }) },
    ]);
    expect([COPILOT_HOME, COPILOT_CACHE_HOME]).toEqual([`${TMPDIR}/copilot`, `${TMPDIR}/copilot-cache`]);
    expect([question?.command, question?.cwd]).toEqual(['copilot', REPOSITORY]);
    expect(Object.keys(question?.environment ?? {})).not.toContain('GH_TOKEN');
  });

  it('asks Claude for no account, because it signs in without one', async () => {
    // ARRANGE
    const asked = '--headless';
    // ACT
    const { ports } = await start('claude');
    // ASSERT
    expect(ports.ran().filter((request) => request.args.includes(asked))).toEqual([]);
  });

  it('lets Claude run bash in the copy, with every ban it has in a folder', async () => {
    // ARRANGE
    const folder = { kind: 'folder' as const, root: '/w' as AbsolutePath };
    const made = world();
    // ACT
    await made.agentHarness.run({ agent: 'claude', message: 'hi', place: folder });
    const plain = made.ports.ran().at(-1)?.args ?? [];
    const { ran } = await start('claude');
    const banned = valueOf(plain, '--disallowedTools') ?? 'none';
    // ASSERT
    expect(valueOf(ran.args, '--allowedTools')?.split(',')).toContain('Bash(bash:*)');
    expect(valueOf(plain, '--allowedTools')?.split(',')).not.toContain('Bash(bash:*)');
    expect(valueOf(ran.args, '--disallowedTools')).toBe(`${banned},CronCreate,RemoteTrigger,WebSearch`);
  });

  it('lets Copilot run bash and write where a check goes, in the copy and nowhere wider', async () => {
    // ARRANGE
    const writable = ['.scratch', 'docs'];
    // ACT
    const { ran } = await start('copilot');
    const allowed = ran.args.filter((argument) => argument.startsWith('--allow-tool='));
    // ASSERT
    expect(allowed).toContain('--allow-tool=shell(bash:*)');
    expect(allowed.filter((argument) => argument.includes('write'))).toEqual(
      writable.map((folder) => `--allow-tool=write(${ran.request.cwd}/${folder}/**)`),
    );
  });

  it.each(AGENTS)('gives %s the proxy, a temporary folder in the copy and no tracker variable', async (agent) => {
    // ARRANGE
    const absent = Object.entries(OUTSIDE).filter(([name]) => name !== 'HOME' && name !== 'PATH');
    // ACT
    const { ran } = await start(agent);
    const { environment, cwd } = ran.request;
    // ASSERT
    expect(absent.filter(([name, value]) => environment[name] === value)).toEqual([]);
    expect(environment.HTTPS_PROXY).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    expect([environment.TMPDIR, environment.PATH]).toEqual([`${cwd}/.iso-tmp`, '/usr/bin']);
  });

  it('answers with the refused connections, which a folder run does not have', async () => {
    // ARRANGE
    const folder = { kind: 'folder' as const, root: '/w' as AbsolutePath };
    // ACT
    const isolated = await start('claude');
    const plain = await world().agentHarness.run({ agent: 'claude', message: 'hi', place: folder });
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
    await hostAgentHarness(ports).run({ agent: 'fake', message: 'hi', place: PLACE });
    const { command, profile } = made.launched();
    // ASSERT
    expect(command).toBe('bash');
    expect(profile).not.toContain('.claude');
    expect(profile).not.toContain('Keychains');
  });

  it.each(AGENTS)('allows %s no listening socket on IP', async (agent) => {
    // ARRANGE
    const rule = '(allow network-bind network-inbound (local ip';
    // ACT
    const { ran } = await start(agent);
    // ASSERT
    expect(ran.profile).not.toContain(rule);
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

  it('starts no Copilot that names no account of the keychain, and removes the copy', async () => {
    // ARRANGE
    const made = world({ authType: 'env' });
    // ACT
    const actual = made.agentHarness.run({ agent: 'copilot', message: 'hi', place: PLACE });
    // ASSERT
    await expect(actual).rejects.toThrow(
      'cannot run copilot isolated: it names no account that is signed in through the keychain',
    );
    expect([made.launches, made.ports.fs.list('/tmp' as AbsolutePath) ?? []]).toEqual([[], []]);
  });

  it('refuses another platform before anything starts', async () => {
    // ARRANGE
    const made = world({ platform: 'linux' });
    // ACT
    const actual = made.agentHarness.run({ agent: 'claude', message: 'hi', place: PLACE });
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

  it.each(REFUSED)('refuses an isolated run of %s before anything is created, and says why', async (agent) => {
    // ARRANGE
    const made = world();
    const reason = `cannot run ${agent} isolated: its own command sandbox cannot start inside ours`;
    // ACT
    // @ts-expect-error
    const actual = made.agentHarness.run({ agent, message: 'hi', place: PLACE });
    // ASSERT
    await expect(actual).rejects.toThrow(`${reason} (docs/decision-records/0003-which-agents-run-isolated.md)`);
    expect([made.ports.ran(), made.launches]).toEqual([[], []]);
  });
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
    const { ran, ports } = await start('claude', {}, setup);
    // ASSERT
    expect(ports.fs.kindOf(ran.request.cwd, false)).toBeUndefined();
  });

  it('removes the copy when the start itself throws', async () => {
    // ARRANGE
    const made = world({ result: new Error('no such binary') });
    // ACT
    const actual = made.agentHarness.run({ agent: 'copilot', message: 'hi', place: PLACE });
    // ASSERT
    await expect(actual).rejects.toThrow('no such binary');
    expect(made.ports.fs.kindOf(made.launched().request.cwd, false)).toBeUndefined();
  });
});
