import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { makeDir, REFINE_SCRIPTS, runBash, writeTree } from '../skills/refine/scripts/test-helpers.ts';

const TEMPLATE = [
  '# Spec',
  '',
  '<!-- Template guidance. A section marked "Must-have" is never empty. -->',
  '',
  '## Problem',
  '<!-- Must-have. Say the problem. -->',
  '',
  '## Acceptance criteria',
  '<!-- Must-have. One checkbox per criterion. -->',
  '',
  '## Notes',
  '<!-- Anything else. -->',
  '',
].join('\n');

const SPEC_TEMPLATE = join(REFINE_SCRIPTS, '../assets/SPEC.md');
const ALL_SECTIONS = [
  'Problem Statement',
  'Solution Description',
  'User Stories',
  'Acceptance Criteria',
  'NFRs (Technical Details) > Security',
  'NFRs (Technical Details) > Performance',
  'Test Definition',
  'Out of Scope',
  'Open Questions',
];

const FILLED_SPEC = [
  '# Title',
  '## Problem Statement',
  'p',
  '## Solution Description',
  's',
  '## User Stories',
  '- **US-1**: x',
  '## Acceptance Criteria',
  '- **AC-1** (US-1): x',
  '## NFRs (Technical Details)',
  '- **Security:** None identified.',
  '- **Performance:** 200 ms.',
  '## Implementation Decisions',
  '## Test Definition',
  't',
  '## Out of Scope',
  'None identified.',
  '## Open Questions',
  'None identified.',
  '',
].join('\n');

function runReal(spec: string) {
  const dir = makeDir('coverage');
  writeTree(dir, { 'spec.md': spec });
  return runBash('coverage.sh', [SPEC_TEMPLATE, join(dir, 'spec.md')], dir);
}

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

describe('success cases with the shipped Template', () => {
  it('lists every Must-have section and item of the untouched SPEC.md', () => {
    // ARRANGE
    const expected = ALL_SECTIONS;
    // ACT
    const result = runReal(readFileSync(SPEC_TEMPLATE, 'utf8'));
    // ASSERT
    expect(result.code).toBe(1);
    expect(result.stdout.trim().split('\n')).toEqual(expected);
  });

  it('passes a filled spec and leaves the optional section alone', () => {
    // ARRANGE
    const spec = FILLED_SPEC;
    // ACT
    const result = runReal(spec);
    // ASSERT
    expect(result.code).toBe(0);
    expect(result.stdout.trim()).toBe('');
  });

  it('lists a Must-have item with nothing after its label', () => {
    // ARRANGE
    const spec = FILLED_SPEC.replace('- **Security:** None identified.', '- **Security:**');
    // ACT
    const result = runReal(spec);
    // ASSERT
    expect(result.code).toBe(1);
    expect(result.stdout.trim()).toBe('NFRs (Technical Details) > Security');
  });

  it('lists a Must-have item that holds only the template comment', () => {
    // ARRANGE
    const spec = FILLED_SPEC.replace('- **Performance:** 200 ms.', '- **Performance:** <!-- Must-have. Latency. -->');
    // ACT
    const result = runReal(spec);
    // ASSERT
    expect(result.stdout.trim()).toBe('NFRs (Technical Details) > Performance');
  });

  it('lists a Must-have item missing from the spec', () => {
    // ARRANGE
    const spec = FILLED_SPEC.replace('- **Performance:** 200 ms.\n', '');
    // ACT
    const result = runReal(spec);
    // ASSERT
    expect(result.stdout.trim()).toBe('NFRs (Technical Details) > Performance');
  });

  it('counts an indented continuation line as the item body', () => {
    // ARRANGE
    const spec = FILLED_SPEC.replace('- **Security:** None identified.', '- **Security:**\n  Only admins write.');
    // ACT
    const result = runReal(spec);
    // ASSERT
    expect(result.code).toBe(0);
  });
});

describe('extra Must-haves', () => {
  it('lists an extra Must-have section that is empty and exits 1', () => {
    // ARRANGE
    const dir = makeDir('coverage');
    const spec = '## Problem\nx\n\n## Acceptance criteria\ny\n\n## Notes\n';
    writeTree(dir, { 'TEMPLATE.md': TEMPLATE, 'spec.md': spec });
    // ACT
    const result = runBash('coverage.sh', [join(dir, 'TEMPLATE.md'), join(dir, 'spec.md'), 'Notes'], dir);
    // ASSERT
    expect(result.code).toBe(1);
    expect(result.stdout.trim()).toBe('Notes');
  });

  it('passes when the extra Must-have section is filled', () => {
    // ARRANGE
    const dir = makeDir('coverage');
    const spec = '## Problem\nx\n\n## Acceptance criteria\ny\n\n## Notes\nz\n';
    writeTree(dir, { 'TEMPLATE.md': TEMPLATE, 'spec.md': spec });
    // ACT
    const result = runBash('coverage.sh', [join(dir, 'TEMPLATE.md'), join(dir, 'spec.md'), 'Notes'], dir);
    // ASSERT
    expect(result.code).toBe(0);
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
    const spec = '## Problem <!-- done -->\ntext\n\n## Acceptance criteria\nx\n';
    // ACT
    const result = run(spec);
    // ASSERT
    expect(result.code).toBe(0);
  });
});

describe('thematic breaks', () => {
  const RULED = [
    '# Story',
    '',
    '### Out of Scope (optional)',
    '<!-- Must-have. What the story leaves out. -->',
    '',
    '---',
    '',
    '### Acceptance Criteria',
    '<!-- Must-have. One checkbox per criterion. -->',
    '',
    '---',
    '',
  ].join('\n');

  it('lists every Must-have of a template run against itself', () => {
    // ARRANGE
    const spec = RULED;
    // ACT
    const result = run(spec, RULED);
    // ASSERT
    expect(result.code).toBe(1);
    expect(result.stdout.trim().split('\n')).toEqual(['Out of Scope (optional)', 'Acceptance Criteria']);
  });

  it.each(['---', '***', '___', '- - -', '  ***  ', '----------'])('does not count %j as content', (rule) => {
    // ARRANGE
    const spec = `## Problem\n<!-- hint -->\n\n${rule}\n\n## Acceptance criteria\nx\n`;
    // ACT
    const result = run(spec);
    // ASSERT
    expect(result.code).toBe(1);
    expect(result.stdout.trim()).toBe('Problem');
  });

  it('counts real text followed by a rule as filled', () => {
    // ARRANGE
    const spec = '## Problem\nPMs lose time.\n\n---\n\n## Acceptance criteria\n- [ ] A\n\n---\n';
    // ACT
    const result = run(spec);
    // ASSERT
    expect(result.code).toBe(0);
  });

  it('counts text after a rule as filled', () => {
    // ARRANGE
    const spec = '## Problem\n---\nPMs lose time.\n\n## Acceptance criteria\nx\n';
    // ACT
    const result = run(spec);
    // ASSERT
    expect(result.code).toBe(0);
  });

  it('counts a two-character run and a dashed word as content', () => {
    // ARRANGE
    const spec = '## Problem\n--\n\n## Acceptance criteria\n--- x\n';
    // ACT
    const result = run(spec);
    // ASSERT
    expect(result.code).toBe(0);
  });

  it('lists a Must-have item followed only by an indented rule', () => {
    // ARRANGE
    const spec = FILLED_SPEC.replace('- **Security:** None identified.', '- **Security:**\n  ---\n---');
    // ACT
    const result = runReal(spec);
    // ASSERT
    expect(result.code).toBe(1);
    expect(result.stdout.trim()).toBe('NFRs (Technical Details) > Security');
  });

  it('lists a Must-have item whose inline value is a rule', () => {
    // ARRANGE
    const spec = FILLED_SPEC.replace('- **Security:** None identified.', '- **Security:** ---');
    // ACT
    const result = runReal(spec);
    // ASSERT
    expect(result.stdout.trim()).toBe('NFRs (Technical Details) > Security');
  });

  it('counts an indented continuation after an item label as filled', () => {
    // ARRANGE
    const spec = FILLED_SPEC.replace('- **Security:** None identified.', '- **Security:**\n  Reviewed.');
    // ACT
    const result = runReal(spec);
    // ASSERT
    expect(result.code).toBe(0);
  });
});
