import { describe, expect, it } from 'vitest';

import { answersWithoutConfig, callOptionsOf } from './call-options.pure.ts';

describe('success cases', () => {
  it('takes the two options out of the call wherever they stand', () => {
    // ARRANGE
    const argv = ['--config', 'a.yaml', 'quick', '--root', 'shop', '--dry-run'];
    // ACT
    const actual = callOptionsOf(argv);
    // ASSERT
    expect(actual).toEqual({ argv: ['quick', '--dry-run'], named: { root: 'shop', config: 'a.yaml' } });
  });

  it.each([
    ['verify', ['quick', '--help'], true],
    ['evals', ['-h'], true],
    ['evals', ['run', '--help'], false],
    ['evals', ['--config', 'a.yaml', '--help'], true],
    ['evals', ['--', '--help'], false],
    ['verify', ['--status', '--config', '-h'], false],
    ['verify', ['quick', '--', '-h'], true],
    ['markdown', ['assess', '--hook'], true],
    ['markdown', ['assess', '--hook', '--config', 'a.yaml'], false],
    ['verify', ['assess', '--hook'], false],
  ])('says whether %s %j answers without the config', (command, argv, expected) => {
    // ARRANGE
    // ACT
    const actual = answersWithoutConfig(command, callOptionsOf(argv));
    // ASSERT
    expect(actual).toBe(expected);
  });
});

describe('failure cases', () => {
  it.each([
    [['--root'], '--root needs a value, such as --root docs/ --config hancrafted.config.yaml'],
    [['--config', '--json'], '--config needs a value, such as --config hancrafted.config.yaml'],
    [['--root', ''], '--root needs a value, such as --root docs/ --config hancrafted.config.yaml'],
    [['--config', 'a', '--config', 'b'], '--config is given twice; keep one'],
    [['--config', 'a', '--root'], '--root needs a value, such as --root docs/ --config hancrafted.config.yaml'],
    [
      ['--config=a.yaml'],
      '--config=a.yaml has its value behind a =; write it behind a space, such as --config hancrafted.config.yaml',
    ],
    [['--root', 'shop'], '--root needs --config, so that the call says which config applies; add --config <file>'],
  ])('names what is wrong in %j', (argv, expected) => {
    // ARRANGE
    // ACT
    const actual = callOptionsOf(argv);
    // ASSERT
    expect(actual.problem).toBe(expected);
  });
});

describe('edge cases', () => {
  it('takes the two options behind -- too, because no other program gets them', () => {
    // ARRANGE
    const argv = ['greeter', '--config', 'a.yaml', '--', '--config', 'b.yaml'];
    // ACT
    const actual = callOptionsOf(argv);
    // ASSERT
    expect(actual).toMatchObject({ argv: ['greeter', '--'], problem: '--config is given twice; keep one' });
  });

  it('leaves a call without the two options as it is', () => {
    // ARRANGE
    const argv = ['run', '--rooted', 'config'];
    // ACT
    const actual = callOptionsOf(argv);
    // ASSERT
    expect(actual).toEqual({ argv, named: {} });
  });
});
