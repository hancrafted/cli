import { describe, expect, it } from 'vitest';

import { memoryPorts } from '../memory-ports.impure.ts';
import { childEnvironment } from './launcher.impure.ts';

const environmentOf = (parent: Record<string, string>, extra?: Record<string, string>) =>
  childEnvironment(memoryPorts({ variables: parent }).machine, extra);

describe('success cases', () => {
  it('passes the parent environment through and adds the extra variables', () => {
    // ARRANGE
    const parent = { PATH: '/bin', HOME: '/home/u' };
    const extra = { TRACEPARENT: '00-a-b-01' };
    const expected = { PATH: '/bin', HOME: '/home/u', TRACEPARENT: '00-a-b-01' };

    // ACT
    const environment = environmentOf(parent, extra);

    // ASSERT
    expect(environment).toEqual(expected);
  });
});

describe('failure cases', () => {
  it('strips every git variable, so a hook-launched run cannot reach the outer repository', () => {
    // ARRANGE
    const parent = { GIT_DIR: '/outer/.git', GIT_INDEX_FILE: '/outer/index', GIT_AUTHOR_NAME: 'a', PATH: '/bin' };
    const expected = { PATH: '/bin' };

    // ACT
    const environment = environmentOf(parent);

    // ASSERT
    expect(environment).toEqual(expected);
  });

  it('unsets CLAUDECODE, so a nested claude does not think it runs inside one', () => {
    // ARRANGE
    const parent = { CLAUDECODE: '1', PATH: '/bin' };
    const expected = { PATH: '/bin' };

    // ACT
    const environment = environmentOf(parent);

    // ASSERT
    expect(environment).toEqual(expected);
  });

  it('strips git variables and CLAUDECODE from the additions too, so no caller can put them back', () => {
    // ARRANGE
    const parent = { PATH: '/bin' };
    const extra = { GIT_DIR: '/outer/.git', CLAUDECODE: '1', TRACEPARENT: '00-a-b-01' };
    const expected = { PATH: '/bin', TRACEPARENT: '00-a-b-01' };

    // ACT
    const environment = environmentOf(parent, extra);

    // ASSERT
    expect(environment).toEqual(expected);
  });
  it("strips the shell's telemetry variables but keeps the ones the harness adds", () => {
    // ARRANGE
    const parent = {
      PATH: '/bin',
      CLAUDE_CODE_ENABLE_TELEMETRY: '1',
      OTEL_EXPORTER_OTLP_HEADERS: 'authorization=Bearer t',
      OTEL_LOG_USER_PROMPTS: '1',
      COPILOT_OTEL_FILE_EXPORTER_PATH: '/tmp/spans',
      TRACEPARENT: '00-shell-01',
    };
    const extra = { TRACEPARENT: '00-a-b-01', OTEL_LOG_USER_PROMPTS: '0' };
    const expected = { PATH: '/bin', TRACEPARENT: '00-a-b-01', OTEL_LOG_USER_PROMPTS: '0' };

    // ACT
    const environment = environmentOf(parent, extra);

    // ASSERT
    expect(environment).toEqual(expected);
  });
});

describe('edge cases', () => {
  it('never lets the parent environment gain a variable it did not hold', () => {
    // ARRANGE
    const parent = { PATH: '/bin' };

    // ACT
    const environment = environmentOf(parent);

    // ASSERT
    expect(Object.keys(environment)).toEqual(Object.keys(parent));
  });

  it('leaves the parent environment untouched', () => {
    // ARRANGE
    const parent = { GIT_DIR: '/x', CLAUDECODE: '1' };
    const before = { ...parent };

    // ACT
    environmentOf(parent, { A: 'b' });

    // ASSERT
    expect(parent).toEqual(before);
  });
});
