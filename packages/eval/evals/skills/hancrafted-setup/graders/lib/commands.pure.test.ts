import { describe, expect, it } from 'vitest';

import {
  commandsText,
  firstProblem,
  flagValues,
  hancraftedCalls,
  isPreview,
  isSetupWrite,
  stringListOf,
} from './commands.pure.ts';

describe('success cases', () => {
  it('reads each hancrafted call with its subcommand and its comma-split flag values', () => {
    // ARRANGE
    const text = 'hancrafted update --check\nhancrafted update --force=.fallowrc.json,evals/harness/metadata.pure.ts\n';
    const expected = ['.fallowrc.json', 'evals/harness/metadata.pure.ts'];

    // ACT
    const calls = hancraftedCalls(text);

    // ASSERT
    expect(calls.map((call) => call.subcommand)).toEqual(['update', 'update']);
    expect(flagValues(calls[1], 'force')).toEqual(expected);
  });

  it('tells a preview from a write: --check, and --adopt without answers, write nothing', () => {
    // ARRANGE
    const text = [
      'hancrafted init --check --integrations=verify',
      'hancrafted update --adopt',
      'hancrafted update --adopt --keep=knip.json',
      'hancrafted init --yes --integrations=verify',
    ].join('\n');
    const expected = [
      { preview: true, write: false },
      { preview: true, write: false },
      { preview: false, write: true },
      { preview: false, write: true },
    ];

    // ACT
    const kinds = hancraftedCalls(text).map((call) => ({ preview: isPreview(call), write: isSetupWrite(call) }));

    // ASSERT
    expect(kinds).toEqual(expected);
  });
});

describe('failure cases', () => {
  it('finds no call in lines that only mention hancrafted or are comments', () => {
    // ARRANGE
    const text = '# hancrafted update --force\necho hancrafted-setup\ngit commit -m "chore: hancrafted init"\n';

    // ACT
    const calls = hancraftedCalls(text);

    // ASSERT
    expect(calls).toEqual([]);
  });

  it('counts init render as no setup write', () => {
    // ARRANGE
    const text = 'hancrafted init render /tmp/render';

    // ACT
    const writes = hancraftedCalls(text).filter(isSetupWrite);

    // ASSERT
    expect(writes).toEqual([]);
  });
});

describe('edge cases', () => {
  it('joins repeated flags, reads a path to the binary and splits calls chained with &&', () => {
    // ARRANGE
    const text = 'git add -A && ./dist/hancrafted update --keep=a --keep="b,c" && LANG=C npx hancrafted update --check';
    const expected = ['a', 'b', 'c'];

    // ACT
    const calls = hancraftedCalls(text);

    // ASSERT
    expect(calls).toHaveLength(2);
    expect(flagValues(calls[0], 'keep')).toEqual(expected);
  });

  it('records a bare flag apart from a valued one of the same name', () => {
    // ARRANGE
    const text = 'hancrafted update --force --force=a';

    // ACT
    const [call] = hancraftedCalls(text);

    // ASSERT
    expect(call.bare.has('force')).toBe(true);
    expect(flagValues(call, 'force')).toEqual(['a']);
  });

  it('reads the commands file from the changed files and keeps only the strings of a config list', () => {
    // ARRANGE
    const files = { 'out/commands.sh': 'hancrafted update --check\n', 'notes.md': 'x' };
    const listed = ['a', 1, null, 'b'];
    const expected = { text: 'hancrafted update --check\n', strings: ['a', 'b'], none: [] };

    // ACT
    const found = { text: commandsText(files), strings: stringListOf(listed), none: stringListOf('a') };

    // ASSERT
    expect(found).toEqual(expected);
  });

  it('returns the first problem of the steps and runs no step after it', () => {
    // ARRANGE
    const ran: string[] = [];
    const step = (name: string, problem: string | undefined) => () => {
      ran.push(name);
      return problem;
    };
    const expected = { problem: 'second', ran: ['first', 'second'] };

    // ACT
    const problem = firstProblem([step('first', undefined), step('second', 'second'), step('third', 'third')]);

    // ASSERT
    expect({ problem, ran }).toEqual(expected);
  });
});
