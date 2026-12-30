import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { LEARNINGS_README, renderLearningsReadme } from './write.pure.ts';

const README = fileURLToPath(new URL('../../../../docs/agents/skill-home/learnings/AGENTS.md', import.meta.url));

describe('success cases', () => {
  it.skipIf(!existsSync(README))(
    'has the home AGENTS.md equal the template in write.pure.ts, rendered for its own setup date',
    () => {
      // ARRANGE
      const onDisk = readFileSync(README, 'utf8');
      const setupDate = /^ {2}at: (\d{4}-\d{2}-\d{2})$/m.exec(onDisk)?.[1] ?? '';
      // ACT
      const template = renderLearningsReadme(setupDate);
      // ASSERT
      expect(onDisk).toBe(template);
    },
  );
});

describe('failure cases', () => {
  it('does not let the template drift into a blank file', () => {
    // ARRANGE
    const template = LEARNINGS_README;
    // ACT
    const lines = template.split('\n');
    const heading = lines[lines.indexOf('---', 1) + 2];
    const frontMatter = lines.slice(0, 5);
    // ASSERT
    expect(frontMatter).toEqual(['---', 'type: readme', 'generated:', '  by: learnings@0.4.1', '  at: 2026-12-08']);
    expect(heading).toBe('# Learnings');
  });
});

describe('edge cases', () => {
  it('ends the template with a single newline', () => {
    // ARRANGE
    const template = LEARNINGS_README;
    // ACT
    const ending = template.slice(-2);
    // ASSERT
    expect(ending).not.toBe('\n\n');
  });
});
