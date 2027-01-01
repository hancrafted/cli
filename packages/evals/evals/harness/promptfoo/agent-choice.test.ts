import { hostAgentHarness } from '@hancrafted/host';
import { memoryPorts } from '@hancrafted/host/testing';
import type { AgentName } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { agentLaunchSettingsOf } from '../launch-settings.pure.ts';
import type { AgentSettings } from '../settings.types.ts';
import { parseProviderConfig } from './agent-choice.ts';

const traitsOf = hostAgentHarness(memoryPorts()).traits;
const refusalUnder = (settings: AgentSettings, agent: AgentName) =>
  hostAgentHarness(memoryPorts(), agentLaunchSettingsOf(settings)).traits(agent).refusal;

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

  it.each(['claude', 'copilot', 'antigravity', 'codex'] as const)(
    'runs the real %s CLI under EVALS_LIVE=1',
    (agent) => {
      // ARRANGE
      const settings = { live: true };

      // ACT
      const refused = refusalUnder(settings, agent);

      // ASSERT
      expect(refused).toBeUndefined();
    },
  );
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
      const refused = refusalUnder({ live: false }, agent);

      // ASSERT
      expect(refused).toMatch(refusal);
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

  it.each([
    ['claude', 'claudeBinary'],
    ['copilot', 'copilotBinary'],
    ['antigravity', 'antigravityBinary'],
    ['codex', 'codexBinary'],
  ] as const)('lets %s run without the live opt-in when %s names a test double', (agent, setting) => {
    // ARRANGE
    const settings = { live: false, [setting]: '/bin/double' };

    // ACT
    const refused = refusalUnder(settings, agent);

    // ASSERT
    expect(refused).toBeUndefined();
  });

  it('lets the fake agent run without EVALS_LIVE', () => {
    // ARRANGE
    const settings = { live: false };

    // ACT
    const refused = refusalUnder(settings, 'fake');

    // ASSERT
    expect(refused).toBeUndefined();
  });
});
