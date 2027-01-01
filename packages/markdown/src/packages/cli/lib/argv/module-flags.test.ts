import { describe, expect, it } from 'vitest';

import { moduleScopedArgv } from './module-flags.pure.ts';

describe('success cases', () => {
  it('scopes the run to the one Module a flag names', () => {
    // ARRANGE
    const argvs = [
      ['check', '--body'],
      ['--frontmatter', 'check'],
    ];
    // ACT
    const actual = argvs.map((argv) => moduleScopedArgv(argv));
    // ASSERT
    expect(actual).toEqual([
      ['body-structure', 'check'],
      ['frontmatter', 'check'],
    ]);
  });
});

describe('failure cases', () => {
  it('leaves a flag it does not own for the command parser to judge', () => {
    // ARRANGE
    const argv = ['check', '--bodies'];
    // ACT
    const actual = moduleScopedArgv(argv);
    // ASSERT
    expect(actual).toEqual(['check', '--bodies']);
  });

  it('treats an Object.prototype member name as a plain argument', () => {
    // ARRANGE
    const argv = ['query', 'constructor', 'toString', '__proto__'];
    // ACT
    const actual = moduleScopedArgv(argv);
    // ASSERT
    expect(actual).toEqual(['query', 'constructor', 'toString', '__proto__']);
  });
});

describe('edge cases', () => {
  it('keeps every Module when both flags or neither is given', () => {
    // ARRANGE
    const argvs = [['check', '--body', '--frontmatter'], ['check']];
    // ACT
    const actual = argvs.map((argv) => moduleScopedArgv(argv));
    // ASSERT
    expect(actual).toEqual([['check'], ['check']]);
  });

  it('counts a repeated flag once', () => {
    // ARRANGE
    const argv = ['check', '--body', '--body'];
    // ACT
    const actual = moduleScopedArgv(argv);
    // ASSERT
    expect(actual).toEqual(['body-structure', 'check']);
  });
});
