import { describe, expect, it } from 'vitest';

import { HELP, parseInvocation } from './command-args.pure.ts';

describe('success cases', () => {
  it('lists --trace-content in the usage line and says what it puts in traces', () => {
    // ARRANGE
    const usage = '[--trace-content]';
    const explanation = 'prompt, response and tool content';

    // ACT
    const invocation = parseInvocation(['--help']);

    // ASSERT
    expect(invocation).toEqual({ kind: 'help' });
    expect(HELP).toContain(usage);
    expect(HELP).toContain(explanation);
  });
});

describe('failure cases', () => {
  it('refuses --trace-content together with --regrade', () => {
    // ARRANGE
    const argv = ['refine', '--trace-content', '--regrade'];

    // ACT
    const parse = () => parseInvocation(argv);

    // ASSERT
    expect(parse).toThrow('--trace-content has no effect with --regrade');
  });
});

describe('edge cases', () => {
  it('parses a run with --trace-content as a run invocation that asks for trace content', () => {
    // ARRANGE
    const argv = ['refine', '--trace-content'];

    // ACT
    const invocation = parseInvocation(argv);

    // ASSERT
    expect(invocation).toMatchObject({ kind: 'run', args: { traceContent: true } });
  });
});
