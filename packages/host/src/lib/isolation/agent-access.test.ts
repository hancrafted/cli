import { describe, expect, it } from 'vitest';
import { AGENT_ACCESS } from './agent-access.pure.ts';

const described = Object.entries(AGENT_ACCESS);

const TRACKER = /(^|\.)github\.com$/;

describe('success cases', () => {
  it('describes Copilot and Claude, the agents that run isolated', () => {
    // ARRANGE
    const agents = ['claude', 'copilot'];
    // ACT
    const actual = Object.keys(AGENT_ACCESS).sort();
    // ASSERT
    expect(actual).toEqual(agents);
  });
});

describe('failure cases', () => {
  it('opens below the home folder only the login keychain, so no credential file, setting or folder with code', () => {
    // ARRANGE
    const keychain = 'Library/Keychains/login.keychain-db';
    const expected = [
      ['claude', [keychain]],
      ['copilot', [keychain]],
    ];
    // ACT
    const actual = described.map(([agent, access]) => [agent, access.reads]);
    // ASSERT
    expect(actual).toEqual(expected);
  });

  it('opens a tracker host to no agent but Copilot, and to Copilot only to sign in', () => {
    // ARRANGE
    const expected = [
      ['claude', [], []],
      ['copilot', [], ['api.github.com']],
    ];
    // ACT
    const actual = described.map(([agent, access]) => [
      agent,
      access.hosts.filter((host) => TRACKER.test(host)),
      access.signInHosts.filter((host) => TRACKER.test(host)),
    ]);
    // ASSERT
    expect(actual).toEqual(expected);
  });

  it('opens no host to Claude where it could trade its sign-in for a new one, which it could not save', () => {
    // ARRANGE
    const expected = ['api.anthropic.com'];
    // ACT
    const { hosts, signInHosts } = AGENT_ACCESS.claude;
    // ASSERT
    expect([...hosts, ...signInHosts]).toEqual(expected);
  });
});

describe('edge cases', () => {
  it('opens to Copilot the three hosts of its plans, and not api.githubcopilot.com, which serves the tracker', () => {
    // ARRANGE
    const expected = ['individual', 'business', 'enterprise'].map((plan) => `api.${plan}.githubcopilot.com`);
    // ACT
    const actual = AGENT_ACCESS.copilot.hosts;
    // ASSERT
    expect(actual).toEqual(expected);
  });
});
