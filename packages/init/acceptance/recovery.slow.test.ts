import { describe, expect, it } from 'vitest';
import { commitConfig, has, run, setUpProject } from './support/project.ts';

describe('success cases', () => {
  describe('a run after a failed one', () => {
    it('applies the whole update once the cause is gone', () => {
      // ARRANGE
      const project = setUpProject('oxfmt');
      commitConfig(project, { integrations: ['knip'] });
      run(project, ['update'], { STAND_IN_FAILS: 'npm' });
      // ACT
      const { status } = run(project, ['update']);
      // ASSERT
      expect(status).toBe(0);
      expect(has(project, 'knip.json')).toBe(true);
      expect(has(project, '.oxfmtrc.json')).toBe(false);
    });
  });
});
