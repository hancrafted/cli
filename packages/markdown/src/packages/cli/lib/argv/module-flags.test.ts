import { describe, expect, it } from 'vitest';
import { moduleScopedArgv } from './module-flags.pure.ts';

describe('moduleScopedArgv', () => {
  it('scopes the run to the one Module a flag names', () => {
    expect(moduleScopedArgv(['check', '--body'])).toEqual(['body-structure', 'check']);
    expect(moduleScopedArgv(['--frontmatter', 'check'])).toEqual(['frontmatter', 'check']);
  });

  it('keeps every Module when both flags or neither is given', () => {
    expect(moduleScopedArgv(['check', '--body', '--frontmatter'])).toEqual(['check']);
    expect(moduleScopedArgv(['check'])).toEqual(['check']);
  });
});
