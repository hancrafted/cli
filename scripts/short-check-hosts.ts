export interface Answer {
  readonly text: string;
  readonly toolCalls: readonly string[];
}

export interface Host {
  readonly binary: string;
  readonly args: (question: string) => string[];
  readonly read: (events: readonly unknown[]) => Answer;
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
        text: messages.map((event) => textAt(event, 'data', 'content')).join('\n'),
        toolCalls: messages
          .flatMap((event) => listAt(event, 'data', 'toolRequests'))
          .map((request) => textAt(request, 'name')),
      };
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
