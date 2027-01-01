import { describe, expect, it } from 'vitest';

import { selfCommand } from './self-command.pure.ts';

describe('success cases', () => {
  it('runs a compiled binary as its own executable', () => {
    // ARRANGE
    const entry = '/$bunfs/root/hancrafted';

    // ACT
    const actual = selfCommand('/usr/local/bin/hancrafted', entry);

    // ASSERT
    expect(actual).toEqual(['/usr/local/bin/hancrafted']);
  });

  it('runs a source checkout as the runtime plus its entry file', () => {
    // ARRANGE
    const entry = '/repo/packages/cli/src/main.ts';

    // ACT
    const actual = selfCommand('/usr/bin/node', entry);

    // ASSERT
    expect(actual).toEqual(['/usr/bin/node', entry]);
  });
});

describe('failure cases', () => {
  it('falls back to the executable alone when the runtime names no entry', () => {
    // ARRANGE
    const entry = undefined;

    // ACT
    const actual = selfCommand('/usr/bin/node', entry);

    // ASSERT
    expect(actual).toEqual(['/usr/bin/node']);
  });
});

describe('edge cases', () => {
  it('treats the Windows embedded prefix as a compiled binary', () => {
    // ARRANGE
    const entry = 'B:/~BUN/root/hancrafted.exe';

    // ACT
    const actual = selfCommand('C:/bin/hancrafted.exe', entry);

    // ASSERT
    expect(actual).toEqual(['C:/bin/hancrafted.exe']);
  });
});
