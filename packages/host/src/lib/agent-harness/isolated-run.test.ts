import type {
  AbsolutePath,
  AgentName,
  AgentTask,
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

const SECURITY = '/usr/bin/security';

const TOKEN = 'made-up-token';

const MARKER = '[sign-in-token-removed]';

const SIGN_IN: Record<Agent, { readonly service: string; readonly variable: string; readonly kind: string }> = {
  copilot: {
    service: 'hancrafted-isolated-copilot',
    variable: 'COPILOT_GITHUB_TOKEN',
    kind: 'a fine-grained personal access token of GitHub with only the permission "Copilot Requests"',
  },
  claude: {
    service: 'hancrafted-isolated-claude',
    variable: 'CLAUDE_CODE_OAUTH_TOKEN',
    kind: 'a token from `claude setup-token`',
  },
};

const HOME = '/home/someone';

const REPOSITORY = '/repository' as AbsolutePath;

const PLACE = { kind: 'isolated', repository: REPOSITORY, commit: 'HEAD' } as const;

const OUTSIDE = {
  HOME,
  PATH: '/usr/bin',
  GH_TOKEN: 'planted',
  GITHUB_TOKEN: 'planted',
  ANTHROPIC_API_KEY: 'planted',
  NPM_TOKEN: 'planted',
  SSH_AUTH_SOCK: '/agent.sock',
  GIT_DIR: '/repository/.git',
  CLAUDECODE: '1',
  CLAUDE_CONFIG_DIR: '/elsewhere',
  COPILOT_HOME: '/elsewhere',
  OTEL_EXPORTER_OTLP_ENDPOINT: 'http://elsewhere',
};

const ENDED: ProcessResult = { code: 0, stdout: '', stderr: '', milliseconds: 0 };

const GIVEN: ProcessResult = { ...ENDED, stdout: `${TOKEN}\n` };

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
  readonly keychain?: ProcessResult;
  readonly result?: ProcessResult | Error;
}

function answerTo(request: ProcessRequest, keychain: ProcessResult): ProcessResult {
  if (request.command === SECURITY) return keychain;
  if (request.command !== 'git') return ENDED;
  if (request.args.includes('--git-common-dir')) return { ...ENDED, stdout: `${REPOSITORY}/.git\n` };
  if (request.args[0] === 'worktree') return { ...ENDED, stdout: `worktree ${REPOSITORY}\n` };
  return { ...ENDED, stdout: 'abc\n' };
}

function world({ platform = 'darwin', result = ENDED, keychain = GIVEN }: Setup = {}) {
  const launches: ProcessRequest[] = [];
  const ports = memoryPorts({
    platform,
    variables: OUTSIDE,
    respond: (request) => {
      if (request.command !== SANDBOX_EXEC) return answerTo(request, keychain);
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
  return { ports, launches, launched, agentHarness: hostAgentHarness(ports) };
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

  it.each(AGENTS)('hands %s its own token from the keychain in one variable, and in no argument', async (agent) => {
    // ARRANGE
    const { service, variable } = SIGN_IN[agent];
    const question = ['find-generic-password', '-s', service, '-w'];
    // ACT
    const { ran, ports } = await start(agent);
    const holding = Object.entries(ran.request.environment).filter(([, value]) => value?.includes(TOKEN));
    const asked = ports.ran().filter((request) => request.command === SECURITY);
    // ASSERT
    expect(holding).toEqual([[variable, TOKEN]]);
    expect(ran.request.args.filter((argument) => argument.includes(TOKEN))).toEqual([]);
    expect(asked.map((request) => request.args)).toEqual([question]);
  });

  it('gives Copilot an empty folder of the copy for its state, and another one for its cache', async () => {
    // ARRANGE
    const folders = ['copilot', 'copilot-cache'];
    // ACT
    const { ran } = await start('copilot');
    const { COPILOT_HOME, COPILOT_CACHE_HOME, TMPDIR } = ran.request.environment;
    // ASSERT
    expect([COPILOT_HOME, COPILOT_CACHE_HOME]).toEqual(folders.map((folder) => `${TMPDIR}/${folder}`));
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

  it.each(AGENTS)(
    'gives %s the proxy, a temporary folder in the copy and no credential of the shell',
    async (agent) => {
      // ARRANGE
      const absent = Object.entries(OUTSIDE).filter(([name]) => name !== 'HOME' && name !== 'PATH');
      // ACT
      const { ran } = await start(agent);
      const { environment, cwd } = ran.request;
      // ASSERT
      expect(absent.filter(([name, value]) => environment[name] === value)).toEqual([]);
      expect(environment.HTTPS_PROXY).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
      expect([environment.TMPDIR, environment.PATH]).toEqual([`${cwd}/.iso-tmp`, '/usr/bin']);
    },
  );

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
    expect(made.ports.ran().filter((request) => request.command === SECURITY)).toEqual([]);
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
  it.each([
    { agent: 'copilot' as const, services: ['com.apple.SecurityServer'] },
    { agent: 'claude' as const, services: [] },
    { agent: 'fake' as const, services: [] },
  ])('opens to $agent of the keychain only the services $services, and no file', async ({ agent, services }) => {
    // ARRANGE
    const made = world();
    const ports = { ...made.ports, assets: { ...made.ports.assets, text: () => 'true' } };
    // ACT
    await hostAgentHarness(ports).run({ agent, message: 'hi', place: PLACE });
    const { profile } = made.launched();
    // ASSERT
    expect(profile.match(/com\.apple\.security[^"]*/gi) ?? []).toEqual(services);
    expect(profile).toMatch(/\(deny file-read-data file-read-xattr [^\n]*\(subpath "\/Library\/Keychains"\)/);
  });

  it.each(AGENTS)('gives %s no argument that turns off its permissions or its own sandbox', async (agent) => {
    // ARRANGE
    const expected: string[] = [];
    // ACT
    const { ran } = await start(agent, { model: 'a-model', skill: 'refine' });
    // ASSERT
    expect(ran.args.filter((argument) => LOOSENING.includes(argument))).toEqual(expected);
  });

  it.each(
    AGENTS.flatMap((agent) => [
      { agent, reason: 'no entry', keychain: { ...ENDED, code: 44, stderr: 'said by security' } },
      { agent, reason: 'an empty entry', keychain: { ...ENDED, stdout: '\n' } },
      { agent, reason: 'an entry that is no token', keychain: { ...ENDED, stdout: 'said by security\n' } },
      { agent, reason: 'a refused question', keychain: { ...GIVEN, code: 128, stderr: 'said by security' } },
      { agent, reason: 'a question without an answer', keychain: { ...GIVEN, code: null, timedOut: true } },
    ]),
  )('refuses $agent with $reason before it makes a copy, and says what is missing', async ({ agent, keychain }) => {
    // ARRANGE
    const { service, kind } = SIGN_IN[agent];
    const made = world({ keychain });
    // ACT
    const error = await made.agentHarness.run({ agent, message: 'hi', place: PLACE }).catch((thrown: Error) => thrown);
    // ASSERT
    expect(error).toEqual(
      new Error(
        `cannot run ${agent} isolated: the keychain gave no token for the service ${service}, ` +
          `because the entry is missing or empty or access was refused. It needs ${kind}. ` +
          `Store it with \`security add-generic-password -U -a "$USER" -s ${service} -w\`, which asks for the token. ` +
          'See https://github.com/hancrafted/cli/blob/main/docs/product/run-an-agent-isolated.md#create-and-store-a-token',
      ),
    );
    expect(made.ports.ran().map((request) => request.command)).toEqual([SECURITY]);
    expect(made.ports.fs.list('/tmp' as AbsolutePath) ?? []).toEqual([]);
  });

  it.each(AGENTS)('puts a marker in place of the token in what %s answers', async (agent) => {
    // ARRANGE
    const said = {
      claude: [
        { type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Bash', input: { [TOKEN]: [TOKEN] } }] } },
        { type: 'result', is_error: false, result: `it is ${TOKEN}, ${TOKEN}` },
      ],
      copilot: [
        { type: 'tool.execution_start', data: { toolName: 'Bash', arguments: { [TOKEN]: [TOKEN] } } },
        { type: 'assistant.message', data: { content: `it is ${TOKEN}, ${TOKEN}` } },
        { type: 'result', exitCode: 0 },
      ],
    };
    const stdout = said[agent].map((line) => JSON.stringify(line)).join('\n');
    // ACT
    const { answer } = await start(agent, {}, { result: { ...ENDED, stdout, stderr: `error: ${TOKEN}` } });
    // ASSERT
    expect(answer).toMatchObject({
      output: `it is ${MARKER}, ${MARKER}`,
      stderr: `error: ${MARKER}`,
      toolCalls: [{ name: 'Bash', input: { [MARKER]: [MARKER] } }],
    });
    expect(JSON.stringify(answer)).not.toContain(TOKEN);
  });

  it.each(AGENTS)('asks no keychain for %s in a folder or as a judge, and hands over no token', async (agent) => {
    // ARRANGE
    const { variable } = SIGN_IN[agent];
    const made = world();
    // ACT
    await made.agentHarness.run({ agent, message: 'hi', place: { kind: 'folder', root: '/w' as AbsolutePath } });
    await made.agentHarness.ask({ agent, message: 'hi' });
    const launched = made.ports.ran();
    // ASSERT
    expect(launched.map((request) => request.command)).toEqual([agent, agent]);
    expect(launched.filter((request) => variable in request.environment)).toEqual([]);
  });

  it.each(AGENTS)('lets no caller give %s another token than the one of the keychain', async (agent) => {
    // ARRANGE
    const { variable } = SIGN_IN[agent];
    // ACT
    const { ran } = await start(agent, { environment: { [variable]: 'mine' } });
    // ASSERT
    expect(ran.request.environment[variable]).toBe(TOKEN);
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

  it.each([
    [
      'starts with "-"',
      '---\nname: triage\n---',
      'the message starts with "-", and an agent CLI can take that for an option',
    ],
    ['is too long', `${'x'.repeat(899_999)}é`, 'the message has 900001 bytes, and an agent CLI takes at most 900000'],
  ])('refuses a message that %s before anything starts, wherever it goes', async (_how, message, reason) => {
    // ARRANGE
    const made = world();
    const place = { kind: 'folder' as const, root: '/w' as AbsolutePath };
    // ACT
    const runs = await Promise.allSettled([
      made.agentHarness.run({ agent: 'claude', message, place: PLACE }),
      made.agentHarness.run({ agent: 'codex', message, place }),
      made.agentHarness.ask({ agent: 'claude', message }),
    ]);
    // ASSERT
    expect(runs).toEqual(runs.map(() => ({ status: 'rejected', reason: new Error(reason) })));
    expect(made.ports.ran()).toEqual([]);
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
  it('passes on a message of the longest size', async () => {
    // ARRANGE
    const message = 'x'.repeat(900_000);
    // ACT
    const { ran } = await start('copilot', { message });
    // ASSERT
    expect(valueOf(ran.args, '-p')).toBe(message);
  });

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

  it('hands over the answer before it removes the copy', async () => {
    // ARRANGE
    const stdout = JSON.stringify({ type: 'result', is_error: false, result: `it is ${TOKEN}` });
    const { agentHarness, ports, launched } = world({ result: { ...ENDED, stdout } });
    const copyNow = () => ports.fs.kindOf(launched().request.cwd, false);
    const seen: unknown[] = [];
    const ended = ({ output }: { readonly output: string }) => void seen.push([output, copyNow()]);
    // ACT
    await agentHarness.run({ agent: 'claude', message: 'hi', place: PLACE, ended });
    // ASSERT
    expect([seen, copyNow()]).toEqual([[[`it is ${MARKER}`, 'directory']], undefined]);
  });

  it('keeps the answer when the copy cannot be removed, and says what stays', async () => {
    // ARRANGE
    const stdout = JSON.stringify({ type: 'result', is_error: false, result: 'done' });
    const { ports, launches } = world({ result: { ...ENDED, stdout } });
    const remove = (folder: AbsolutePath) => {
      if (launches.length > 0) throw new Error('ENOTEMPTY: the copy');
      ports.fs.remove(folder);
    };
    const agentHarness = hostAgentHarness({ ...ports, fs: { ...ports.fs, remove } });
    // ACT
    const actual = await agentHarness.run({ agent: 'claude', message: 'hi', place: PLACE });
    // ASSERT
    expect(actual).toMatchObject({
      output: 'done',
      leftBehind: expect.stringContaining('ENOTEMPTY: the copy') as string,
    });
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
