import { describe, expect, it } from 'vitest';
import { adr, project, treeOf } from './support/project.ts';

describe('success cases', () => {
  it.each([
    [['--help'], ['adr check', 'adr sync', 'adr packs list']],
    [['sync', '-h'], ['adr sync']],
  ])('explains the command and changes nothing for %j', (args, subcommands) => {
    // ARRANGE
    const folder = project();

    // ACT
    const outcome = adr(folder, args);

    // ASSERT
    expect(outcome.status).toBe(0);
    for (const subcommand of subcommands) expect(outcome.stdout).toContain(subcommand);
    expect(treeOf(folder)).toEqual({});
  });
});

describe('failure cases', () => {
  it.each([[[]], [['no-such-subcommand']], [['sync', '--no-such-flag']], [['check', '--output', 'no-such-format']]])(
    'refuses %j, shows the usage and changes nothing',
    (args) => {
      // ARRANGE
      const folder = project();

      // ACT
      const outcome = adr(folder, args);

      // ASSERT
      expect(outcome.status).toBe(2);
      expect(outcome.stderr).toMatch(/usage/i);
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
