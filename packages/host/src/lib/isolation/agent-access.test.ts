import { describe, expect, it } from 'vitest';
import { AGENT_ACCESS } from './agent-access.pure.ts';

const described = Object.entries(AGENT_ACCESS);

const TRACKER = /(^|\.)github\.com$/;

const isInside = (entry: string, roots: readonly string[]): boolean =>
  roots.some((root) => entry === root || entry.startsWith(`${root}/`));

describe('success cases', () => {
  it('describes Copilot and Claude, the agents that run isolated', () => {
    // ARRANGE
    const agents = ['claude', 'copilot'];
    // ACT
    const actual = Object.keys(AGENT_ACCESS).sort();
    // ASSERT
    expect(actual).toEqual(agents);
  });

  it('names every frozen and hidden path inside the state of its agent', () => {
    // ARRANGE
    const entries = described.flatMap(([, access]) =>
      [...access.frozen, ...access.hidden].map((entry) => ({ entry, state: access.state })),
    );
    // ACT
    const actual = entries.filter(({ entry, state }) => !isInside(entry, state)).map(({ entry }) => entry);
    // ASSERT
    expect(actual).toEqual([]);
  });
});

describe('failure cases', () => {
  it('lets no agent write the keychains it may read', () => {
    // ARRANGE
    const keychains = 'Library/Keychains';
    // ACT
    const actual = described.filter(([, a]) => a.state.includes(keychains) && !a.frozen.includes(keychains));
    // ASSERT
    expect(actual).toEqual([]);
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
