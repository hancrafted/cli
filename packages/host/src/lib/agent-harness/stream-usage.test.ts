import { describe, expect, it } from 'vitest';
import { parseAntigravityStream } from './antigravity-stream.pure.ts';
import { parseClaudeStream } from './claude-stream.pure.ts';
import { parseCodexStream } from './codex-stream.pure.ts';
import { parseCopilotStream } from './copilot-stream.pure.ts';

const lines = (...events: readonly unknown[]): string => events.map((event) => JSON.stringify(event)).join('\n');

const claudeModel = (tokens: { input: number; cacheRead: number; cacheCreation: number; output: number }) => ({
  inputTokens: tokens.input,
  cacheReadInputTokens: tokens.cacheRead,
  cacheCreationInputTokens: tokens.cacheCreation,
  outputTokens: tokens.output,
});

const claudeResult = (fields: Readonly<Record<string, unknown>>) =>
  lines({ type: 'result', is_error: false, result: 'done', ...fields });

const copilotResult = lines({ type: 'result', exitCode: 0, usage: { premiumRequests: 2, sessionDurationMs: 9 } });

const copilotModel = (inputTokens: number, cacheReadTokens: number, outputTokens: number) => ({
  requests: { count: 1, cost: 1 },
  usage: { inputTokens, cacheReadTokens, cacheWriteTokens: 5, outputTokens, reasoningTokens: 1 },
});

const codexTurn = {
  type: 'turn.completed',
  usage: { input_tokens: 100, cached_input_tokens: 80, output_tokens: 10, reasoning_output_tokens: 4 },
};

const antigravity = (...steps: readonly unknown[]) =>
  lines({ event: 'init', conversation_id: 'main' }, ...steps, {
    event: 'result',
    result: {
      status: 'SUCCESS',
      response: 'done',
      usage: { input_tokens: 278, output_tokens: 4, thinking_tokens: 0, cache_read_tokens: 30_214 },
    },
  });

describe('success cases', () => {
  it('sums every model of a Claude run, counting cache reads and writes as input', () => {
    // ARRANGE
    const stdout = claudeResult({
      total_cost_usd: 0.5,
      usage: { input_tokens: 1, output_tokens: 1 },
      modelUsage: {
        'claude-opus': claudeModel({ input: 10, cacheRead: 100, cacheCreation: 1000, output: 7 }),
        'claude-haiku': claudeModel({ input: 20, cacheRead: 200, cacheCreation: 2000, output: 3 }),
      },
    });
    const expected = { inputTokens: 3330, cachedInputTokens: 300, outputTokens: 10, costDollars: 0.5 };

    // ACT
    const { usage, models } = parseClaudeStream(stdout);

    // ASSERT
    expect(usage).toStrictEqual(expected);
    expect(models).toEqual(['claude-opus', 'claude-haiku']);
  });

  it('sums every model of a Copilot usage report, whose input already holds the cached tokens', () => {
    // ARRANGE
    const report = JSON.stringify({
      totalPremiumRequestCost: 3,
      modelMetrics: { 'claude-opus': copilotModel(1000, 600, 50), 'claude-haiku': copilotModel(200, 100, 5) },
    });
    const expected = { inputTokens: 1200, cachedInputTokens: 700, outputTokens: 55, premiumRequests: 3 };

    // ACT
    const { usage, models } = parseCopilotStream(copilotResult, report);

    // ASSERT
    expect(usage).toStrictEqual(expected);
    expect(models).toEqual(['claude-opus', 'claude-haiku']);
  });

  it('takes the Codex turn usage, whose input already holds the cached tokens', () => {
    // ARRANGE
    const expected = { inputTokens: 100, cachedInputTokens: 80, outputTokens: 10 };

    // ACT
    const { usage } = parseCodexStream(lines(codexTurn));

    // ASSERT
    expect(usage).toStrictEqual(expected);
  });

  it('adds the Antigravity cache reads to its input, which leaves them out', () => {
    // ARRANGE
    const expected = { inputTokens: 30_492, cachedInputTokens: 30_214, outputTokens: 4 };

    // ACT
    const { usage } = parseAntigravityStream(antigravity());

    // ASSERT
    expect(usage).toStrictEqual(expected);
  });
});

describe('failure cases', () => {
  it.each([
    ['no usage report', undefined],
    ['a cut off usage report', '{"modelMetrics":{"a":'],
    ['a usage report without models', '{"modelMetrics":{}}'],
  ])('keeps only the premium requests of the Copilot stream with %s', (_case, report) => {
    // ARRANGE
    const expected = { premiumRequests: 2 };

    // ACT
    const { usage } = parseCopilotStream(copilotResult, report);

    // ASSERT
    expect(usage).toStrictEqual(expected);
  });

  it('leaves out a token count that one model of a Claude run does not report, instead of a partial sum', () => {
    // ARRANGE
    const stdout = claudeResult({
      modelUsage: {
        a: claudeModel({ input: 1, cacheRead: 2, cacheCreation: 3, output: 4 }),
        b: { inputTokens: 'many', outputTokens: 5 },
      },
    });
    const expected = { outputTokens: 9 };

    // ACT
    const { usage } = parseClaudeStream(stdout);

    // ASSERT
    expect(usage).toStrictEqual(expected);
  });

  it.each([
    ['Claude', () => parseClaudeStream(claudeResult({}))],
    [
      'a Claude crash that zeroes its cost',
      () => parseClaudeStream(claudeResult({ total_cost_usd: 0, modelUsage: {} })),
    ],
    ['Copilot', () => parseCopilotStream(lines({ type: 'result', exitCode: 0 }))],
    ['Codex', () => parseCodexStream(lines({ type: 'turn.completed' }))],
    ['Antigravity', () => parseAntigravityStream(lines({ event: 'result', result: { status: 'SUCCESS' } }))],
  ])('reports no usage, and no zero, for %s without one', (_case, parse) => {
    // ARRANGE
    const nothing = undefined;

    // ACT
    const { usage } = parse();

    // ASSERT
    expect(usage).toBe(nothing);
  });
});

describe('edge cases', () => {
  it.each([
    [
      'Claude',
      () =>
        parseClaudeStream(
          claudeResult({
            is_error: true,
            result: 'quota exceeded',
            modelUsage: { a: claudeModel({ input: 1, cacheRead: 2, cacheCreation: 3, output: 4 }) },
          }),
        ),
      { failure: 'quota exceeded', usage: { inputTokens: 6, cachedInputTokens: 2, outputTokens: 4 } },
    ],
    [
      'Copilot',
      () =>
        parseCopilotStream(
          lines({ type: 'session.error', data: { message: 'quota exceeded' } }, JSON.parse(copilotResult)),
        ),
      { failure: 'quota exceeded', usage: { premiumRequests: 2 } },
    ],
    [
      'Antigravity',
      () =>
        parseAntigravityStream(
          lines(
            { event: 'init', conversation_id: 'main' },
            { event: 'result', result: { status: 'ERROR', error: 'quota exceeded', usage: { output_tokens: 4 } } },
          ),
        ),
      { failure: 'quota exceeded', usage: { outputTokens: 4 } },
    ],
  ])('reports what a failed run of %s used beside its failure', (_case, parse, expected) => {
    // ARRANGE
    const wanted = expected;

    // ACT
    const { failure, usage } = parse();

    // ASSERT
    expect({ failure, usage }).toStrictEqual(wanted);
  });

  it.each(['1e999', '-1', 'null', '"5"'])('takes %s for no count of tokens', (count) => {
    // ARRANGE
    const stdout = `{"type":"turn.completed","usage":{"input_tokens":${count},"output_tokens":0}}`;

    // ACT
    const { usage } = parseCodexStream(stdout);

    // ASSERT
    expect(usage).toStrictEqual({ outputTokens: 0 });
  });

  it('leaves out a sum that is too large for a number', () => {
    // ARRANGE
    const huge = claudeModel({ input: 1e308, cacheRead: 1e308, cacheCreation: 0, output: 1 });

    // ACT
    const { usage } = parseClaudeStream(claudeResult({ modelUsage: { huge } }));

    // ASSERT
    expect(usage).toStrictEqual({ cachedInputTokens: 1e308, outputTokens: 1 });
  });

  it('reports no usage for a Codex run with subagents, whose tokens the turn may leave out', () => {
    // ARRANGE
    const stdout = lines({ type: 'item.completed', item: { type: 'collab_tool_call' } }, codexTurn);

    // ACT
    const { usage } = parseCodexStream(stdout);

    // ASSERT
    expect(usage).toBeUndefined();
  });

  it('reports no usage for an Antigravity run with subagents, whose tokens the result may leave out', () => {
    // ARRANGE
    const step = { event: 'step_update', step_update: { conversation_id: 'child', state: 'DONE' } };

    // ACT
    const { usage } = parseAntigravityStream(antigravity(step));

    // ASSERT
    expect(usage).toBeUndefined();
  });
});
