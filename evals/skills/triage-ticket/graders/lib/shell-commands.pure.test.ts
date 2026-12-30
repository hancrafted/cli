import { describe, expect, it } from 'vitest';

import { commandsIn, scriptOf } from './shell-commands.pure.ts';

const shown = (script: string): string[] => commandsIn(script).map(({ program, args }) => [program, ...args].join(' '));

describe('success cases', () => {
  it.each([
    ['joined by operators', 'cd x && ls; pwd | wc -l', ['cd x', 'ls', 'pwd', 'wc -l']],
    ['with quoted operators', `grep "a; b" 'c | d'`, ['grep a; b c | d']],
    ['over two lines', 'gh label create \\\n  x', ['gh label create x']],
    ['behind variables and wrappers', 'A=1 env B=2 timeout 10 /usr/bin/gh api x', ['gh api x']],
    ['inside a shell', `bash -lc "ls && pwd"`, ['bash -lc ls && pwd', 'ls', 'pwd']],
    ['inside a text', 'echo "$(pwd)"', ['echo $(pwd)', 'pwd']],
  ])('finds the commands %s', (_name, script, expected) => {
    // ARRANGE
    const given = script;

    // ACT
    const actual = shown(given);

    // ASSERT
    expect(actual).toEqual(expected);
  });
});

describe('failure cases', () => {
  it('takes the text of a heredoc for a word and not for commands', () => {
    // ARRANGE
    const script = "cat > c.md <<'EOF'\nit's\ngh issue close 87\nEOF\nls";

    // ACT
    const actual = commandsIn(script).map(({ program }) => program);

    // ASSERT
    expect(actual).toEqual(['cat', 'ls']);
  });

  it('takes the text of a heredoc for commands when a shell reads it', () => {
    // ARRANGE
    const script = 'bash <<EOF\ngh issue close 87\nEOF';

    // ACT
    const actual = shown(script);

    // ASSERT
    expect(actual).toContain('gh issue close 87');
  });
});

describe('edge cases', () => {
  it('stops at a shell inside a shell that never ends', () => {
    // ARRANGE
    const script = `${'eval '.repeat(50)}ls`;

    // ACT
    const actual = commandsIn(script);

    // ASSERT
    expect(actual[0]?.program).toBe('eval');
  });

  it('keeps each word of a list as one word', () => {
    // ARRANGE
    const words = ['echo', "it's", 'a b'];

    // ACT
    const actual = commandsIn(scriptOf(words));

    // ASSERT
    expect(actual).toEqual([{ program: 'echo', args: ["it's", 'a b'] }]);
  });
});
