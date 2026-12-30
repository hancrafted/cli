import { describe, expect, it } from 'vitest';
import { adr, project, treeOf } from './support/project.ts';

describe('success cases', () => {
  it.each([[['--help']], [['sync', '-h']]])('explains each subcommand and changes nothing for %j', (args) => {
    // ARRANGE
    const folder = project();

    // ACT
    const outcome = adr(folder, args);

    // ASSERT
    expect(outcome.status).toBe(0);
    for (const subcommand of ['adr check', 'adr sync', 'adr packs list']) expect(outcome.stdout).toContain(subcommand);
    expect(treeOf(folder)).toEqual({});
  });
});

describe('failure cases', () => {
  it.each([[['no-such-subcommand']], [['sync', '--no-such-flag']], [['check', '--output', 'no-such-format']]])(
    'refuses %j, shows the usage and changes nothing',
    (args) => {
      // ARRANGE
      const folder = project();

      // ACT
      const outcome = adr(folder, args);

      // ASSERT
      expect(outcome.status).toBe(2);
      expect(outcome.stderr).toContain('usage');
      expect(treeOf(folder)).toEqual({});
    },
  );
});

describe('edge cases', () => {
  it.each([[['sync', '--pack']], [['check', '--base']]])('refuses %j, whose option has no value', (args) => {
    // ARRANGE
    const folder = project();

    // ACT
    const outcome = adr(folder, args);

    // ASSERT
    expect(outcome.status).toBe(2);
    expect(treeOf(folder)).toEqual({});
  });
});
