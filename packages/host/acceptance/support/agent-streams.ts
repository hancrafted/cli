import type { AgentName } from '@hancrafted/kernel';

export type RealAgent = Exclude<AgentName, 'fake'>;

export interface RecordedAgent {
  readonly agent: RealAgent;
  readonly command: string;
  readonly skillFolder: string;
  readonly always: readonly (readonly string[])[];
  readonly tuned: readonly (readonly string[])[];
  readonly bannedIn: (args: readonly string[]) => readonly string[];
  readonly success: string;
  readonly failure: string;
  readonly cutOff: string;
  readonly toolCall: { readonly name: string; readonly input: unknown };
}

export const TUNING = { model: 'a-model', effort: 'low', contextWindow: 1_000_000 };

const valueAfter = (args: readonly string[], option: string): string => args[args.indexOf(option) + 1] ?? '';

const insideOf = (rules: readonly string[], pattern: RegExp): string[] =>
  rules.flatMap((rule) => pattern.exec(rule)?.[1] ?? []);

const lines = (...events: readonly unknown[]): string => events.map((event) => `${JSON.stringify(event)}\n`).join('');

const claudeSays = (...content: readonly unknown[]) => ({ type: 'assistant', message: { content } });

const claude: RecordedAgent = {
  agent: 'claude',
  command: 'claude',
  skillFolder: '.claude/skills',
  always: [['--output-format', 'stream-json'], ['--verbose'], ['--permission-mode', 'acceptEdits']],
  tuned: [
    ['--model', 'a-model'],
    ['--effort', 'low'],
    ['--autocompact', '1000000'],
  ],
  bannedIn: (args) => insideOf(valueAfter(args, '--disallowedTools').split(','), /^Bash\((.*):\*\)$/),
  toolCall: { name: 'Read', input: { file_path: 'a.md' } },
  success: lines(
    claudeSays({ type: 'text', text: 'Reading.' }),
    claudeSays({ type: 'tool_use', name: 'Read', input: { file_path: 'a.md' } }),
    { ...claudeSays({ type: 'text', text: 'from a subagent' }), parent_tool_use_id: 'task' },
    claudeSays({ type: 'text', text: 'Which one?' }),
    { type: 'result', is_error: false, result: 'Which one?' },
  ),
  failure: lines({ type: 'result', is_error: true, result: 'limit reached' }),
  cutOff: lines(claudeSays({ type: 'text', text: 'Reading.' })),
};

const copilotSays = (content: string, more = {}) => ({ type: 'assistant.message', data: { content }, ...more });

const copilot: RecordedAgent = {
  agent: 'copilot',
  command: 'copilot',
  skillFolder: '.github/skills',
  always: [['--output-format', 'json'], ['--silent'], ['--no-ask-user'], ['--trust-folder']],
  tuned: [
    ['--model', 'a-model'],
    ['--reasoning-effort', 'low'],
    ['--context', 'long_context'],
  ],
  bannedIn: (args) => insideOf(args, /^--deny-tool=shell\((.*)\)$/),
  toolCall: { name: 'view', input: { path: 'a.md' } },
  success: lines(
    copilotSays('Reading.'),
    { type: 'tool.execution_start', data: { toolName: 'view', arguments: { path: 'a.md' } } },
    copilotSays('from a subagent', { agentId: 'agent-1' }),
    copilotSays('Which one?\n'),
    { type: 'result', exitCode: 0 },
  ),
  failure: lines({ type: 'session.error', data: { message: 'limit reached' } }, { type: 'result', exitCode: 1 }),
  cutOff: lines(copilotSays('Reading.')),
};

const codexDid = (item: unknown) => ({ type: 'item.completed', item });

const codex: RecordedAgent = {
  agent: 'codex',
  command: 'codex',
  skillFolder: '.agents/skills',
  always: [['--json'], ['--sandbox', 'workspace-write'], ['--ask-for-approval', 'never']],
  tuned: [
    ['--model', 'a-model'],
    ['--effort', 'low'],
    ['-c', 'model_context_window=1000000'],
  ],
  bannedIn: () => [],
  toolCall: { name: 'command_execution', input: { command: 'cat a.md' } },
  success: lines(
    codexDid({ type: 'agent_message', text: 'Reading.' }),
    codexDid({ id: '1', type: 'command_execution', command: 'cat a.md', aggregated_output: 'x', exit_code: 0 }),
    codexDid({ type: 'agent_message', text: 'Which one?\n' }),
    { type: 'turn.completed', usage: {} },
  ),
  failure: lines({ type: 'turn.failed', error: { message: 'limit reached' } }),
  cutOff: lines(codexDid({ type: 'agent_message', text: 'Reading.' })),
};

const antigravityStarts = { event: 'init', conversation_id: 'main' };

const antigravityDid = (update: object) => ({
  event: 'step_update',
  step_update: { conversation_id: 'main', state: 'DONE', step_type: 'agent_response', ...update },
});

const antigravity: RecordedAgent = {
  agent: 'antigravity',
  command: 'agy',
  skillFolder: '.agents/skills',
  always: [['--output-format', 'stream-json'], ['--sandbox'], ['--mode', 'accept-edits']],
  tuned: [
    ['--model', 'a-model'],
    ['--effort', 'low'],
  ],
  bannedIn: (args) => {
    const settings = JSON.parse(valueAfter(args, '--settings')) as { permissions: { deny: string[] } };
    return insideOf(settings.permissions.deny, /^command\((.*)\)$/);
  },
  toolCall: { name: 'run_command', input: { CommandLine: 'cat a.md' } },
  success: lines(
    antigravityStarts,
    antigravityDid({ step_index: 1, text_delta: 'Reading.' }),
    antigravityDid({
      step_index: 2,
      step_type: 'tool',
      tool_name: 'run_command',
      tool_info: { parameters: { CommandLine: 'cat a.md' } },
    }),
    antigravityDid({ step_index: 1, conversation_id: 'child', text_delta: 'from a subagent' }),
    antigravityDid({ step_index: 3, state: 'ACTIVE', text_delta: 'Which ' }),
    antigravityDid({ step_index: 3, text_delta: 'one?' }),
    { event: 'result', result: { status: 'SUCCESS', response: 'Which one?' } },
  ),
  failure: lines(antigravityStarts, { event: 'result', result: { status: 'ERROR', error: 'limit reached' } }),
  cutOff: lines(antigravityStarts, antigravityDid({ step_index: 1, text_delta: 'Reading.' })),
};

export const RECORDED_AGENTS: readonly RecordedAgent[] = [claude, copilot, codex, antigravity];
