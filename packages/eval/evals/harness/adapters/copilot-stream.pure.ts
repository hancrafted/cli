import type { ParsedRun } from '../cli-agent.ts';
import { isRecord } from '../guards.pure.ts';
import type { SkillCall } from '../tool-call.types.ts';

const SKILL_TOOL = 'skill';

interface CopilotEvent {
  readonly type: string;
  readonly data: Readonly<Record<string, unknown>>;
}

interface Start {
  readonly id: unknown;
  readonly name: string;
  readonly skill: unknown;
}

function parseLine(line: string): CopilotEvent[] {
  try {
    const event: unknown = JSON.parse(line);
    if (!isRecord(event) || typeof event.type !== 'string' || !isRecord(event.data)) return [];
    return [{ type: event.type, data: event.data }];
  } catch {
    return [];
  }
}

const dataOf = (events: readonly CopilotEvent[], type: string) =>
  events.filter((event) => event.type === type).map((event) => event.data);

const replyOf = (events: readonly CopilotEvent[]): string => {
  const replies = dataOf(events, 'assistant.message').flatMap(({ content }) =>
    typeof content === 'string' && content.trim() !== '' ? [content.trim()] : [],
  );
  return replies.at(-1) ?? '';
};

const startsOf = (events: readonly CopilotEvent[]): Start[] =>
  dataOf(events, 'tool.execution_start').flatMap((data) =>
    typeof data.toolName === 'string'
      ? [{ id: data.toolCallId, name: data.toolName, skill: isRecord(data.arguments) && data.arguments.skill }]
      : [],
  );

const skillCallOf = (start: Start, failed: ReadonlySet<unknown>): SkillCall[] => {
  if (start.name !== SKILL_TOOL || typeof start.skill !== 'string') return [];
  return [{ name: start.skill, ...(failed.has(start.id) ? { is_error: true } : {}) }];
};

export function parseCopilotStream(stdout: string): ParsedRun {
  const events = stdout.split('\n').flatMap(parseLine);
  const starts = startsOf(events);
  const failed = new Set(
    dataOf(events, 'tool.execution_complete')
      .filter((data) => data.success === false)
      .map((data) => data.toolCallId),
  );
  return {
    output: replyOf(events),
    toolCalls: starts.map(({ name }) => ({ name, input: undefined })),
    skillCalls: starts.flatMap((start) => skillCallOf(start, failed)),
  };
}
