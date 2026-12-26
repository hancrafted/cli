import { describe, expect, it } from 'vitest';

import { sectionOf, specPathOf } from './spec-sections.pure.ts';

describe('success cases', () => {
  it('passes when a section is read up to the next heading', () => {
    // ARRANGE
    const spec = '## A\n\nalpha\n\n## B\n\nbeta\n';

    // ACT
    const section = sectionOf(spec, 'A');

    // ASSERT
    expect(section).toContain('alpha');
    expect(section).not.toContain('beta');
  });

  it('passes when the spec.md path is found under a Session folder', () => {
    // ARRANGE
    const files = { '.scratch/refine/x/spec.md': '', '.scratch/refine/x/decisions.md': '' };

    // ACT
    const path = specPathOf(files);

    // ASSERT
    expect(path).toBe('.scratch/refine/x/spec.md');
  });
});

describe('failure cases', () => {
  it('fails when the section is absent, reading undefined', () => {
    // ARRANGE
    const spec = '## A\n\nalpha\n';

    // ACT
    const section = sectionOf(spec, 'B');

    // ASSERT
    expect(section).toBeUndefined();
  });
});

describe('edge cases', () => {
  it('passes when template comments are stripped from the section', () => {
    // ARRANGE
    const spec = '## A\n\n<!-- guidance mentions beta -->\nalpha\n';

    // ACT
    const section = sectionOf(spec, 'A');

    // ASSERT
    expect(section).not.toContain('beta');
  });
});
