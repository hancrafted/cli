import type { AbsolutePath } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { memoryPorts } from '../memory-ports.impure.ts';
import { profilePaths } from './check-profile.pure.ts';
import type { RefusalLog, RefusalWatch, Workbench } from './check-workshop.types.ts';
import { showsOwnRefusal } from './open-eyes.impure.ts';

const path = (text: string) => text as AbsolutePath;

const at = (root: string) => ({
  base: path(root),
  root: path(`${root}/copy`),
  temporary: path(`${root}/copy/.iso-tmp`),
  remove: () => Promise.resolve(),
});

const benchWith = (markers: RefusalWatch[]): Workbench => ({
  ports: memoryPorts(),
  settings: { logProgram: '', rowProgram: '', runLimitMilliseconds: 1, prepareLimitMilliseconds: 1 },
  origin: {
    home: path('/Users/someone'),
    source: { gitDirectory: path('/a/.git'), commit: 'c', locations: [path('/a')] },
    searchPath: '/bin',
  },
  accountHome: '/Users/someone',
  prepared: at('/private/var/folders/x/iso-1'),
  markers,
});

const bench = benchWith([]);

const logThat = (isReading: boolean, isNamed: boolean, asked: readonly string[] = []): RefusalLog => {
  const watch: RefusalWatch = {
    refusals: () => [],
    isUnclear: () => false,
    isNamed: () => isNamed,
    askedPaths: () => asked,
    stop: () => undefined,
  };
  return {
    isReading: () => isReading,
    watch: () => watch,
    follow: () => undefined,
    complaint: () => '',
    close: () => undefined,
  };
};

const GIVEN = { tag: 'made-up', waitMilliseconds: 0 };

describe('success cases', () => {
  it('takes our own refusal from a reader that still reads', async () => {
    // ARRANGE
    const log = logThat(true, true);
    // ACT
    const actual = await showsOwnRefusal(bench, log, GIVEN);
    // ASSERT
    expect(actual).toBe(true);
  });

  it('learns which path macOS asks for in our name, also from a line that comes after the refusal', async () => {
    // ARRANGE
    const asked: string[] = [];
    const learning = benchWith([]);
    await showsOwnRefusal(learning, logThat(true, true, asked), GIVEN);
    // ACT
    asked.push('/tools/started-us');
    // ASSERT
    expect(profilePaths(learning, path('/a')).askedByUs).toEqual(['/tools/started-us']);
  });
});

describe('failure cases', () => {
  it('takes our own refusal from no reader that ended, because it can have missed others', async () => {
    // ARRANGE
    const log = logThat(false, true);
    // ACT
    const actual = await showsOwnRefusal(bench, log, GIVEN);
    // ASSERT
    expect(actual).toBe(false);
  });
});

describe('edge cases', () => {
  it('does not wait longer than it was told for a refusal that never shows', async () => {
    // ARRANGE
    const log = logThat(true, false);
    // ACT
    const actual = await showsOwnRefusal(bench, log, GIVEN);
    // ASSERT
    expect(actual).toBe(false);
  });
});
