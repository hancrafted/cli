import { describe, expect, it } from 'vitest';
import { copilotJudgeArgs } from './copilot-judge.ts';

describe('success cases', () => {
  it('asks for one silent, non-interactive reply', () => {
    // ARRANGE
    const expected = ['--silent', '--no-ask-user'];

    // ACT
    const args = copilotJudgeArgs(undefined);

    // ASSERT
    expect(args).toEqual(expect.arrayContaining(expected));
  });

  it('adds the model it is given', () => {
    // ARRANGE
    const expected = ['--model', 'claude-sonnet-5.5'];

    // ACT
    const args = copilotJudgeArgs('claude-sonnet-5.5');

    // ASSERT
    expect(args.slice(-expected.length)).toEqual(expected);
  });
});

describe('failure cases', () => {
  it('never grants the judge a tool', () => {
    // ARRANGE
    const flags = ['--allow-tool', '--allow-all-tools', '--allow-all', '--yolo'];

    // ACT
    const args = copilotJudgeArgs('claude-sonnet-5.5');

    // ASSERT
    expect(args).toContain('--available-tools=');
    expect(args.filter((argument) => flags.some((flag) => argument.startsWith(flag)))).toEqual([]);
  });
});

describe('edge cases', () => {
  it('leaves --model out when none is named', () => {
    // ARRANGE
    const flag = '--model';

    // ACT
    const args = copilotJudgeArgs(undefined);

    // ASSERT
    expect(args.length).toBeGreaterThan(0);
    expect(args).not.toContain(flag);
  });
});
