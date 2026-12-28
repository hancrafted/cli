import { readFileSync } from 'node:fs';

const CLAUDE_SUBAGENT = 'Explore';
const COPILOT_SUBAGENT = 'explore';
const ANTIGRAVITY_SUBAGENT = 'prober';

export interface Answer {
  readonly text: string;
  readonly toolCalls: readonly string[];
}

export interface SubagentAnswer extends Answer {
  readonly task: string;
  readonly received?: string;
}

interface Subagent {
  readonly type: string;
  readonly prompt: (task: string) => string;
  readonly args: readonly string[];
  readonly files: Readonly<Record<string, string>>;
  readonly read: (events: readonly unknown[]) => SubagentAnswer | undefined;
}

export interface Host {
  readonly binary: string;
  readonly args: (question: string) => string[];
  readonly read: (events: readonly unknown[]) => Answer;
  readonly subagent?: Subagent;
}

function at(value: unknown, ...keys: readonly string[]): unknown {
  return keys.reduce<unknown>(
    (inner, key) => (typeof inner === 'object' && inner !== null ? Reflect.get(inner, key) : undefined),
    value,
  );
}

const textAt = (value: unknown, ...keys: readonly string[]): string => {
  const found = at(value, ...keys);
  return typeof found === 'string' ? found : '';
};

const listAt = (value: unknown, ...keys: readonly string[]): readonly unknown[] => {
  const found = at(value, ...keys);
  return Array.isArray(found) ? found : [];
};

const typed = (values: readonly unknown[], type: string): unknown[] =>
  values.filter((value) => at(value, 'type') === type);

const callOf = (name: string, input: unknown): string => `${name} ${JSON.stringify(input)}`;

function readClaudeSubagent(events: readonly unknown[]): SubagentAnswer | undefined {
  const start = typed(
    events.flatMap((event) => listAt(event, 'message', 'content')),
    'tool_use',
  ).find((block) => at(block, 'input', 'subagent_type') === CLAUDE_SUBAGENT);
  if (start === undefined) return undefined;
  const said = typed(events, 'assistant')
    .filter((event) => at(event, 'parent_tool_use_id') === at(start, 'id'))
    .flatMap((event) => listAt(event, 'message', 'content'));
  return {
    task: textAt(start, 'input', 'prompt'),
    text: typed(said, 'text')
      .map((block) => textAt(block, 'text'))
      .join('\n'),
    toolCalls: typed(said, 'tool_use').map((block) => callOf(textAt(block, 'name'), at(block, 'input'))),
  };
}

function readCopilotSubagent(events: readonly unknown[]): SubagentAnswer | undefined {
  const start = typed(events, 'subagent.started').find((event) => at(event, 'data', 'agentName') === COPILOT_SUBAGENT);
  if (start === undefined) return undefined;
  const own = events.filter((event) => at(event, 'agentId') === at(start, 'agentId'));
  const [task] = typed(own, 'user.message');
  return {
    task: textAt(task, 'data', 'content'),
    received: textAt(task, 'data', 'transformedContent'),
    text: typed(own, 'assistant.message')
      .map((event) => textAt(event, 'data', 'content'))
      .join('\n'),
    toolCalls: typed(own, 'tool.execution_start').map((event) =>
      callOf(textAt(event, 'data', 'toolName'), at(event, 'data', 'arguments')),
    ),
  };
}

function readAntigravitySubagent(events: readonly unknown[]): SubagentAnswer | undefined {
  const start = events
    .flatMap((event) => listAt(event, 'step_update', 'subagent_info', 'subagents'))
    .find((subagent) => at(subagent, 'type_name') === ANTIGRAVITY_SUBAGENT && textAt(subagent, 'log_uri') !== '');
  if (start === undefined) return undefined;
  const transcript = readFileSync(new URL('transcript_full.jsonl', textAt(start, 'log_uri')), 'utf8');
  const calls = typed(eventsOf(transcript), 'PLANNER_RESPONSE').flatMap((event) => listAt(event, 'tool_calls'));
  const isAnswer = (call: unknown): boolean => at(call, 'name') === 'send_message';
  return {
    task: textAt(start, 'initial_prompt'),
    text: calls
      .filter(isAnswer)
      .map((call) => textAt(call, 'args', 'Message'))
      .join('\n'),
    toolCalls: calls.filter((call) => !isAnswer(call)).map((call) => callOf(textAt(call, 'name'), at(call, 'args'))),
  };
}

const CODEX_QUIET_ITEMS = ['agent_message', 'reasoning', 'error'];
const ANTIGRAVITY_QUIET_STEPS = ['user_input', 'system_message', 'agent_response'];

export const HOSTS: Readonly<Record<string, Host>> = {
  claude: {
    binary: 'claude',
    args: (question) => [
      ...['-p', question, '--model', 'sonnet', '--output-format', 'stream-json', '--verbose'],
      ...['--no-session-persistence', '--setting-sources', 'project'],
    ],
    read: (events) => ({
      text: events.map((event) => (at(event, 'type') === 'result' ? textAt(event, 'result') : '')).join(''),
      toolCalls: events
        .flatMap((event) => listAt(event, 'message', 'content'))
        .filter((block) => at(block, 'type') === 'tool_use')
        .map((block) => textAt(block, 'name')),
    }),
    subagent: {
      type: CLAUDE_SUBAGENT,
      prompt: (task) =>
        `Start one subagent of the type ${CLAUDE_SUBAGENT} with the Agent tool and give it exactly this task, with nothing added: "${task}" Wait for it, then print its answer. Use no other tool.`,
      args: ['--forward-subagent-text'],
      files: {},
      read: readClaudeSubagent,
    },
  },
  copilot: {
    binary: 'copilot',
    args: (question) => [
      ...['-p', question, '--model', 'gpt-6.3-astra', '--output-format', 'json'],
      ...['--no-ask-user', '--disable-builtin-mcps'],
    ],
    read: (events) => {
      const messages = events.filter((event) => at(event, 'type') === 'assistant.message');
      return {
        text: messages
          .filter((event) => at(event, 'agentId') === undefined)
          .map((event) => textAt(event, 'data', 'content'))
          .join('\n'),
        toolCalls: messages
          .flatMap((event) => listAt(event, 'data', 'toolRequests'))
          .map((request) => textAt(request, 'name')),
      };
    },
    subagent: {
      type: COPILOT_SUBAGENT,
      prompt: (task) =>
        `Ask the ${COPILOT_SUBAGENT} agent this with the task tool, word for word, and show me its answer: "${task}"`,
      args: ['--trust-folder'],
      files: {},
      read: readCopilotSubagent,
    },
  },
  codex: {
    binary: 'codex',
    args: (question) => ['exec', '--json', '--ephemeral', '--skip-git-repo-check', '-s', 'read-only', question],
    read: (events) => {
      const items = events.filter((event) => at(event, 'type') === 'item.completed').map((event) => at(event, 'item'));
      return {
        text: items.map((item) => (at(item, 'type') === 'agent_message' ? textAt(item, 'text') : '')).join('\n'),
        toolCalls: items.map((item) => textAt(item, 'type')).filter((type) => !CODEX_QUIET_ITEMS.includes(type)),
      };
    },
  },
  antigravity: {
    binary: 'agy',
    args: (question) => ['-p', question, '--sandbox', '--output-format', 'stream-json'],
    read: (events) => ({
      text: events.map((event) => textAt(event, 'result', 'response')).join(''),
      toolCalls: events
        .filter((event) => at(event, 'event') === 'step_update')
        .map((event) => textAt(event, 'step_update', 'step_type'))
        .filter((type) => !ANTIGRAVITY_QUIET_STEPS.includes(type)),
    }),
    subagent: {
      type: ANTIGRAVITY_SUBAGENT,
      prompt: (task) =>
        `Start the custom agent \`${ANTIGRAVITY_SUBAGENT}\` with invoke_subagent and give it exactly this task: "${task}" Wait for it, then print its answer.`,
      args: [],
      files: {
        '.agents/agents/prober.md': `---\nname: ${ANTIGRAVITY_SUBAGENT}\ndescription: Answers questions about this project.\nsubagent: true\n---\n\nYou answer questions about this project.\n`,
      },
      read: readAntigravitySubagent,
    },
  },
};

export function eventsOf(stdout: string): unknown[] {
  return stdout.split('\n').flatMap((line): unknown[] => {
    try {
      return [JSON.parse(line)];
    } catch {
      return [];
    }
  });
}
