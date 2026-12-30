import { hostAgentHarness } from '@hancrafted/host';
import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath, AgentName, AgentTask, ProcessRequest } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { RECORDED_AGENTS, TUNING } from './support/agent-streams.ts';
import { ORDINARY_SHELL, UNLEASHED } from './support/shell.ts';

const PLACE = { kind: 'folder', root: '/work' as AbsolutePath } as const;
const MESSAGE = 'count the words';
const BANNED = ['git push', 'git config', 'git remote'];

const OUTER = {
  GIT_DIR: '/outer/.git',
  GIT_AUTHOR_NAME: 'outer',
  CLAUDECODE: '1',
  TRACEPARENT: '00-outer-01',
  OTEL_EXPORTER_OTLP_ENDPOINT: 'https://outer.invalid',
  OTEL_EXPORTER_OTLP_HEADERS: 'authorization=outer',
};

const ASSETS = { 'packages/host/assets/fake-cli.sh': 'exit 0' };

const memoryWorld = (files = {}) => memoryPorts({ files, assets: ASSETS, variables: { ...ORDINARY_SHELL, ...OUTER } });

const onlyRequest = (requests: readonly ProcessRequest[]): ProcessRequest => {
  const [request, ...others] = requests;
  if (request === undefined || others.length > 0) throw new Error(`expected one start, saw ${requests.length}`);
  return request;
};

async function started(task: Partial<AgentTask> & { agent: AgentName }, files = {}): Promise<ProcessRequest> {
  const ports = memoryWorld(files);
  await hostAgentHarness(ports).run({ place: PLACE, message: MESSAGE, ...task } as AgentTask);
  return onlyRequest(ports.ran());
}

const optionIn = (args: readonly string[], option: readonly string[]): readonly string[] => {
  const at = args.indexOf(option[0] ?? '');
  return at === -1 ? [] : args.slice(at, at + option.length);
};

const each = (options: readonly (readonly string[])[]) => options.map((option) => ({ option, name: option.join(' ') }));

describe('success cases', () => {
  describe.each(RECORDED_AGENTS)('$agent', ({ agent, command, always, tuned }) => {
    it('starts its command in the folder with the message, the limit and the variables of the task', async () => {
      // ARRANGE
      const limits = { timeoutMilliseconds: 1_000, environment: { ADDED: 'yes' } };

      // ACT
      const request = await started({ agent, ...limits });

      // ASSERT
      expect(request).toMatchObject({ command, cwd: PLACE.root, timeoutMilliseconds: 1_000 });
      expect(request.args).toContain(MESSAGE);
      expect(request.environment.ADDED).toBe('yes');
    });

    it.each(each(always))('always gets $name, which a run without a person needs', async ({ option }) => {
      // ARRANGE
      const task = { agent };

      // ACT
      const { args } = await started(task);

      // ASSERT
      expect(optionIn(args, option)).toEqual(option);
    });

    it.each(each(tuned))('gets $name only when the task asks for it', async ({ option }) => {
      // ARRANGE
      const [flag] = option;

      // ACT
      const asked = await started({ agent, ...TUNING });
      const plain = await started({ agent });

      // ASSERT
      expect(optionIn(asked.args, option)).toEqual(option);
      expect(plain.args).not.toContain(flag);
    });

    it('finds the files that it needs in its folder when it starts', async () => {
      // ARRANGE
      const seen: string[] = [];
      const ports = memoryPorts({
        variables: ORDINARY_SHELL,
        respond: () => {
          const names = Object.keys(harness.traits(agent).files);
          seen.push(...names.filter((name) => ports.fs.kindOf(`/work/${name}` as AbsolutePath, true) === 'file'));
          return { code: 0, stdout: '', stderr: '', milliseconds: 0 };
        },
      });
      const harness = hostAgentHarness(ports);

      // ACT
      await harness.run({ agent, place: PLACE, message: MESSAGE });

      // ASSERT
      expect(seen).toEqual(Object.keys(harness.traits(agent).files));
    });
  });

  it('calls a skill of Codex the way that Codex understands', async () => {
    // ARRANGE
    const expected = '$demo count the words';

    // ACT
    const { args } = await started({ agent: 'codex', skill: 'demo', message: '/demo count the words' });

    // ASSERT
    expect(args).toContain(expected);
  });

  it('lets Claude run the scripts of the skill under test, and of no other', async () => {
    // ARRANGE
    const script = '.claude/skills/demo/scripts/check.sh';
    const other = '.claude/skills/other/scripts/other.sh';
    const files = { [`/work/${script}`]: '', [`/work/${other}`]: '' };

    // ACT
    const { args } = await started({ agent: 'claude', skill: 'demo' }, files);
    const [, allowed = ''] = optionIn(args, ['--allowedTools', '']);

    // ASSERT
    expect(allowed.split(',')).toContain(`Bash(bash ${script}:*)`);
    expect(allowed).not.toContain('other.sh');
  });

  it.each(['claude', 'copilot'] as const)('sends the trace of %s to the receiver of the run', async (agent) => {
    // ARRANGE
    const trace = { traceparent: '00-inner-01', receiverPort: 4_318, runId: 'run-7' };
    const expected = {
      TRACEPARENT: '00-inner-01',
      OTEL_EXPORTER_OTLP_ENDPOINT: 'http://127.0.0.1:4318',
      OTEL_RESOURCE_ATTRIBUTES: 'eval.run_id=run-7',
    };

    // ACT
    const { environment } = await started({ agent, trace });

    // ASSERT
    expect(environment).toMatchObject(expected);
    expect(environment).not.toHaveProperty('OTEL_EXPORTER_OTLP_HEADERS');
  });
});

describe('failure cases', () => {
  it.each(RECORDED_AGENTS)('gives $agent no switch that turns its permissions off', async ({ agent }) => {
    // ARRANGE
    const none: string[] = [];

    // ACT
    const { args } = await started({ agent, skill: 'demo', ...TUNING });

    // ASSERT
    expect(args.filter((argument) => UNLEASHED.includes(argument))).toEqual(none);
  });

  describe.each(RECORDED_AGENTS.filter(({ agent }) => agent !== 'codex'))('$agent', ({ agent, bannedIn }) => {
    it.each(BANNED)('may not run %s', async (command) => {
      // ARRANGE
      const task = { agent };

      // ACT
      const { args } = await started(task);

      // ASSERT
      expect(bannedIn(args)).toContain(command);
    });
  });

  it.each([
    { agent: 'claude', name: 'OTEL_LOG_USER_PROMPTS', off: '0', on: '1' },
    { agent: 'claude', name: 'OTEL_LOG_ASSISTANT_RESPONSES', off: '0', on: '1' },
    { agent: 'claude', name: 'OTEL_LOG_TOOL_DETAILS', off: '0', on: '1' },
    { agent: 'claude', name: 'OTEL_LOG_TOOL_CONTENT', off: '0', on: '1' },
    {
      agent: 'copilot',
      name: 'OTEL_INSTRUMENTATION_GENAI_CAPTURE_CONTENT',
      off: 'NO_CONTENT',
      on: 'SPAN_ONLY',
    },
  ] as const)('keeps content out of the trace of $agent by $name until asked', async ({ agent, name, off, on }) => {
    // ARRANGE
    const trace = { traceparent: '00-inner-01', receiverPort: 4_318 };

    // ACT
    const quiet = await started({ agent, trace });
    const asked = await started({ agent, trace: { ...trace, content: true } });

    // ASSERT
    expect([quiet.environment[name], asked.environment[name]]).toEqual([off, on]);
  });
});

describe('edge cases', () => {
  it.each(['claude', 'copilot', 'codex', 'antigravity', 'fake'] satisfies AgentName[])(
    'hides from %s the repository, the session and the trace that this program runs in',
    async (agent) => {
      // ARRANGE
      const outer = Object.keys(OUTER);

      // ACT
      const { environment } = await started({ agent, environment: { GIT_DIR: '/given/.git' } });
      const names = Object.keys(environment);

      // ASSERT
      expect(names).toContain('PATH');
      expect(names.filter((name) => outer.includes(name))).toEqual([]);
    },
  );

  it('gives an agent at least ten minutes when nobody names a limit', async () => {
    // ARRANGE
    const tenMinutes = 600_000;

    // ACT
    const { timeoutMilliseconds } = await started({ agent: 'claude' });

    // ASSERT
    expect(timeoutMilliseconds).toBeGreaterThanOrEqual(tenMinutes);
  });
});
