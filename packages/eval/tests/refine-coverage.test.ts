import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { makeDir, runBash, writeTree } from './refine-helpers';

const TEMPLATE = [
  '# Spec',
  '',
  '## Problem <!-- Must-have: who hurts and why -->',
  '<!-- Say the problem. -->',
  '',
  '## Acceptance criteria <!-- Must-have -->',
  '<!-- One checkbox per criterion. -->',
  '',
  '## Notes',
  '<!-- Anything else. -->',
  '',
].join('\n');

function run(spec: string, template = TEMPLATE) {
  const dir = makeDir('coverage');
  writeTree(dir, { 'TEMPLATE.md': template, 'spec.md': spec });
  return runBash('coverage.sh', [join(dir, 'TEMPLATE.md'), join(dir, 'spec.md')], dir);
}

describe('success cases', () => {
  it('exits 0 and lists nothing when every Must-have is filled', () => {
    // ARRANGE
    const spec = '# Spec\n\n## Problem\nPMs lose time.\n\n## Acceptance criteria\n- [ ] A\n\n## Notes\n';
    // ACT
    const result = run(spec);
    // ASSERT
    expect(result.code).toBe(0);
    expect(result.stdout.trim()).toBe('');
  });

  it('lists a Must-have whose body is empty and exits 1', () => {
    // ARRANGE
    const spec = '# Spec\n\n## Problem\nPMs lose time.\n\n## Acceptance criteria\n\n## Notes\nx\n';
    // ACT
    const result = run(spec);
    // ASSERT
    expect(result.code).toBe(1);
    expect(result.stdout.trim()).toBe('Acceptance criteria');
  });

  it('lists a Must-have whose body is still the template comment', () => {
    // ARRANGE
    const spec = '## Problem\n<!-- Say the problem. -->\n\n## Acceptance criteria\n- [ ] A\n';
    // ACT
    const result = run(spec);
    // ASSERT
    expect(result.code).toBe(1);
    expect(result.stdout.trim()).toBe('Problem');
  });
});

describe('failure cases', () => {
  it('lists a Must-have missing from the spec', () => {
    // ARRANGE
    const spec = '## Problem\nPMs lose time.\n';
    // ACT
    const result = run(spec);
    // ASSERT
    expect(result.code).toBe(1);
    expect(result.stdout.trim()).toBe('Acceptance criteria');
  });

  it('lists every empty Must-have, one per line', () => {
    // ARRANGE
    const spec = '# Spec\n';
    // ACT
    const result = run(spec);
    // ASSERT
    expect(result.code).toBe(1);
    expect(result.stdout.trim().split('\n')).toEqual(['Problem', 'Acceptance criteria']);
  });

  it('refuses a call with a missing file', () => {
    // ARRANGE
    const dir = makeDir('coverage');
    // ACT
    const result = runBash('coverage.sh', [join(dir, 'a.md'), join(dir, 'b.md')], dir);
    // ASSERT
    expect(result.code).toBe(2);
    expect(result.stderr).toContain('Usage');
  });
});

describe('edge cases', () => {
  it('does not list a section without the Must-have marker', () => {
    // ARRANGE
    const spec = '## Problem\nx\n\n## Acceptance criteria\ny\n\n## Notes\n';
    // ACT
    const result = run(spec);
    // ASSERT
    expect(result.code).toBe(0);
  });

  it('treats a multi-line comment as empty', () => {
    // ARRANGE
    const spec = '## Problem\n<!--\nSay the problem\nin two lines.\n-->\n\n## Acceptance criteria\nx\n';
    // ACT
    const result = run(spec);
    // ASSERT
    expect(result.stdout.trim()).toBe('Problem');
  });

  it('counts text after a comment on the same line as a body', () => {
    // ARRANGE
    const spec = '## Problem\n<!-- hint --> Real text.\n\n## Acceptance criteria\nx\n';
    // ACT
    const result = run(spec);
    // ASSERT
    expect(result.code).toBe(0);
  });

  it('ends a body at a deeper heading, which does not fill its parent', () => {
    // ARRANGE
    const spec = '## Problem\n### Sub\ntext\n\n## Acceptance criteria\nx\n';
    // ACT
    const result = run(spec);
    // ASSERT
    expect(result.stdout.trim()).toBe('Problem');
  });

  it('reads CRLF files', () => {
    // ARRANGE
    const spec = '## Problem\r\nPMs lose time.\r\n\r\n## Acceptance criteria\r\n\r\n';
    // ACT
    const result = run(spec, TEMPLATE.replaceAll('\n', '\r\n'));
    // ASSERT
    expect(result.stdout.trim()).toBe('Acceptance criteria');
  });

  it('matches a spec heading that carries a trailing comment', () => {
    // ARRANGE
    const spec = '## Problem <!-- Must-have -->\ntext\n\n## Acceptance criteria\nx\n';
    // ACT
    const result = run(spec);
    // ASSERT
    expect(result.code).toBe(0);
  });
});
