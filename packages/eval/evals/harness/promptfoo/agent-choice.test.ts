import { binaryFor, hostAgentHarness } from '@hancrafted/host';
import { memoryPorts } from '@hancrafted/host/testing';
import { describe, expect, it } from 'vitest';
import { agentLaunchSettingsOf } from '../launch-settings.pure.ts';
import { parseProviderConfig } from './agent-choice.ts';

const traitsOf = hostAgentHarness(memoryPorts()).traits;

describe('success cases', () => {
  it('reads the agent and the skill to install', () => {
    // ARRANGE
    const expected = { agent: 'fake', skill: 'refine' };

    // ACT
    const config = parseProviderConfig({ agent: 'fake', skill: 'refine' }, traitsOf);

    // ASSERT
    expect(config).toEqual(expected);
  });

  it('keeps an optional model', () => {
    // ARRANGE
    const expected = 'haiku';

    // ACT
    const config = parseProviderConfig({ agent: 'claude', skill: 'refine', model: 'haiku' }, traitsOf);

    // ASSERT
    expect(config.model).toBe(expected);
  });

  it('keeps an optional reasoning effort on copilot', () => {
    // ARRANGE
    const expected = 'low';

    // ACT
    const config = parseProviderConfig({ agent: 'copilot', model: 'claude-opus-5.5', effort: 'low' }, traitsOf);

    // ASSERT
    expect(config.effort).toBe(expected);
  });

  it('keeps an optional effort on claude', () => {
    // ARRANGE
    const expected = 'low';

    // ACT
    const config = parseProviderConfig({ agent: 'claude', model: 'claude-opus-5-5', effort: 'low' }, traitsOf);

    // ASSERT
    expect(config.effort).toBe(expected);
  });

  it.each([
    { agent: 'copilot', contextWindow: 1_000_000 },
    { agent: 'claude', contextWindow: 1_000_000 },
    { agent: 'codex', effort: 'medium', contextWindow: 872_000 },
    { agent: 'antigravity', effort: 'medium' },
  ])('passes when %j comes back as written', (value) => {
    // ARRANGE
    const expected = value;

    // ACT
    const config = parseProviderConfig(value, traitsOf);

    // ASSERT
    expect(config).toEqual(expected);
  });

  it('lets the fake agent run without EVALS_LIVE', () => {
    // ARRANGE
    const settings = { live: false };

    // ACT
    const binary = binaryFor('fake', agentLaunchSettingsOf(settings));

    // ASSERT
    expect(binary).toBeUndefined();
  });

  it('runs a real CLI under EVALS_LIVE=1', () => {
    // ARRANGE
    const settings = { live: true };

    // ACT
    const binary = binaryFor('claude', agentLaunchSettingsOf(settings));

    // ASSERT
    expect(binary).toBeUndefined();
  });
});

describe('failure cases', () => {
  it.each([
    undefined,
    {},
    { agent: 'gemini', skill: 'x' },
    { agent: 'fake', skill: '../x' },
    { agent: 'copilot', effort: 'turbo' },
    { agent: 'copilot', effort: 3 },
    { agent: 'claude', effort: 'minimal' },
    { agent: 'fake', effort: 'low' },
    { agent: 'codex', effort: 'minimal' },
    { agent: 'codex', contextWindow: 1_000_000 },
    { agent: 'antigravity', contextWindow: 1_000_000 },
    { agent: 'claude', contextWindow: '1000000' },
  ])('refuses %j', (value) => {
    // ARRANGE
    const refusal = /provider config/;

    // ACT
    const parse = () => parseProviderConfig(value, traitsOf);

    // ASSERT
    expect(parse).toThrow(refusal);
  });

  it.each(['claude', 'copilot', 'antigravity', 'codex'] as const)(
    'refuses %s without EVALS_LIVE=1, naming the opt-in',
    (agent) => {
      // ARRANGE
      const refusal = /EVALS_LIVE=1/;

      // ACT
      const choose = () => binaryFor(agent, agentLaunchSettingsOf({ live: false }));

      // ASSERT
      expect(choose).toThrow(refusal);
    },
  );
});

describe('edge cases', () => {
  it('leaves the skill out when the config names none, so the eval folder name stands in', () => {
    // ARRANGE
    const expected = { agent: 'fake' };

    // ACT
    const config = parseProviderConfig({ agent: 'fake' }, traitsOf);

    // ASSERT
    expect(config).toEqual(expected);
  });

  it('runs a binary the settings name without the live opt-in, so a test double stands in', () => {
    // ARRANGE
    const expected = '/bin/double';

    // ACT
    const binary = binaryFor('copilot', agentLaunchSettingsOf({ live: false, copilotBinary: expected }));

    // ASSERT
    expect(binary).toBe(expected);
  });
});
