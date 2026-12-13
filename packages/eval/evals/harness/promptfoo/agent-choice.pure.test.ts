import { describe, expect, it } from 'vitest';
import { binaryFor, parseProviderConfig } from './agent-choice.pure.ts';

describe('parseProviderConfig', () => {
  it('reads the agent and the skill to install', () => {
    expect(parseProviderConfig({ agent: 'fake', skill: 'refine' })).toEqual({ agent: 'fake', skill: 'refine' });
  });

  it('leaves the skill out when the config names none, so the eval folder name stands in', () => {
    expect(parseProviderConfig({ agent: 'fake' })).toEqual({ agent: 'fake' });
  });

  it('keeps an optional model', () => {
    expect(parseProviderConfig({ agent: 'claude', skill: 'refine', model: 'haiku' }).model).toBe('haiku');
  });

  it('keeps an optional reasoning effort on copilot', () => {
    expect(parseProviderConfig({ agent: 'copilot', model: 'claude-opus-5.5', effort: 'low' }).effort).toBe('low');
  });

  it('keeps an optional effort on claude', () => {
    expect(parseProviderConfig({ agent: 'claude', model: 'claude-opus-5-5', effort: 'low' }).effort).toBe('low');
  });

  it.each([
    undefined,
    {},
    { agent: 'gemini', skill: 'x' },
    { agent: 'fake', skill: '../x' },
    { agent: 'copilot', effort: 'turbo' },
    { agent: 'copilot', effort: 3 },
    { agent: 'claude', effort: 'minimal' },
    { agent: 'fake', effort: 'low' },
  ])('refuses %j', (value) => {
    expect(() => parseProviderConfig(value)).toThrow(/provider config/);
  });
});

describe('binaryFor', () => {
  it('lets the fake agent run without EVALS_LIVE', () => {
    expect(binaryFor('fake', {})).toBeUndefined();
  });

  it.each(['claude', 'copilot'] as const)('refuses %s without EVALS_LIVE=1, naming the opt-in', (agent) => {
    expect(() => binaryFor(agent, {})).toThrow(/EVALS_LIVE=1/);
  });

  it('runs a real CLI under EVALS_LIVE=1', () => {
    expect(binaryFor('claude', { EVALS_LIVE: '1' })).toBeUndefined();
  });

  it('runs a binary named by EVALS_<AGENT>_BIN without EVALS_LIVE, so a test double stands in', () => {
    expect(binaryFor('copilot', { EVALS_COPILOT_BIN: '/bin/double' })).toBe('/bin/double');
  });
});
