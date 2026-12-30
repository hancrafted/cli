import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { TRACKER_KINDS } from '../config/tracker-kinds.pure.ts';
import { TRACKER_ADAPTERS } from './tracker-adapters.impure.ts';

const place = { repository: 'octocat/tools', cwd: '/project' as AbsolutePath };

describe('success cases', () => {
  it.each(TRACKER_KINDS)('makes a tracker of the configured repository for the kind %s', (kind) => {
    // ARRANGE
    const ports = memoryPorts({});
    // ACT
    const actual = TRACKER_ADAPTERS[kind](ports, place);
    // ASSERT
    expect(actual.repository).toBe(place.repository);
  });
});

describe('failure cases', () => {
  it('has no adapter for a kind that the config does not allow', () => {
    // ARRANGE
    const allowed: readonly string[] = TRACKER_KINDS;
    // ACT
    const actual = Object.keys(TRACKER_ADAPTERS).filter((kind) => !allowed.includes(kind));
    // ASSERT
    expect(actual).toEqual([]);
  });
});

describe('edge cases', () => {
  it('asks the tracker nothing while it is made', () => {
    // ARRANGE
    const ports = memoryPorts({});
    // ACT
    for (const kind of TRACKER_KINDS) TRACKER_ADAPTERS[kind](ports, place);
    // ASSERT
    expect(ports.ran()).toEqual([]);
  });
});
