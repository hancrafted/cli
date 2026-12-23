import type { ParsedRun } from '../cli-agent.ts';
import { isRecord } from '../guards.pure.ts';
import type { SkillCall, ToolCall } from '../tool-call.types.ts';

interface ContentBlock {
  readonly type?: string;
  readonly id?: string;
  readonly name?: string;
  readonly input?: unknown;
  readonly tool_use_id?: string;
  readonly is_error?: boolean;
}

interface StreamEvent {
  readonly type?: string;
  readonly is_error?: boolean;
  readonly result?: string;
  readonly message?: { readonly content?: readonly ContentBlock[] };
}

const isStreamEvent = (value: unknown): value is StreamEvent => isRecord(value);

function parseLine(line: string): StreamEvent | undefined {
  try {
    const event: unknown = JSON.parse(line);
    return isStreamEvent(event) ? event : undefined;
  } catch {
    return undefined;
  }
}

const blocksOf = (event: StreamEvent, type: string): readonly ContentBlock[] => {
  const content = event.message?.content;
  return Array.isArray(content) ? content.filter((block) => block.type === type) : [];
};

const toolUsesOf = (events: readonly StreamEvent[]): ContentBlock[] =>
  events.filter((event) => event.type === 'assistant').flatMap((event) => blocksOf(event, 'tool_use'));

const failedUses = (events: readonly StreamEvent[]): ReadonlySet<string | undefined> =>
  new Set(
    events
      .flatMap((event) => blocksOf(event, 'tool_result'))
      .filter((block) => block.is_error === true)
      .map((block) => block.tool_use_id),
  );

const toolCallOf = ({ name, input }: ContentBlock): ToolCall[] => (typeof name === 'string' ? [{ name, input }] : []);

const skillCallOf = (block: ContentBlock, failed: ReadonlySet<string | undefined>): SkillCall[] => {
  const skill = block.name === 'Skill' && isRecord(block.input) ? block.input.skill : undefined;
  if (typeof skill !== 'string') return [];
  return [{ name: skill, ...(failed.has(block.id) ? { is_error: true } : {}) }];
};

export function parseClaudeStream(stdout: string): ParsedRun {
  const events = stdout
    .split('\n')
    .map(parseLine)
    .filter((event): event is StreamEvent => event !== undefined);
  const result = events.filter((event) => event.type === 'result').at(-1);
  const output = result?.is_error ? `error: ${result.result ?? ''}` : (result?.result ?? '');
  const uses = toolUsesOf(events);
  const failed = failedUses(events);
  return {
    output,
    toolCalls: uses.flatMap(toolCallOf),
    skillCalls: uses.flatMap((block) => skillCallOf(block, failed)),
  };
}
