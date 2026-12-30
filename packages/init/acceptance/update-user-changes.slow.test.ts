import { describe, expect, it } from 'vitest';
import { commitAll, commitFiles, read, run, setUpProject } from './support/project.ts';

const FORMAT_CONFIG = '.oxfmtrc.json';
const EDITED = '{ "printWidth": 77 }\n';

describe('edge cases', () => {
  describe('a kept file', () => {
    it('stays kept under a bare --force and goes back to hancrafted when --force names it', () => {
      // ARRANGE
      const project = setUpProject('oxfmt');
      const shipped = read(project, FORMAT_CONFIG);
      commitFiles(project, { [FORMAT_CONFIG]: EDITED });
      run(project, ['update', `--keep=${FORMAT_CONFIG}`]);
      commitAll(project);
      // ACT
      run(project, ['update', '--force']);
      const afterBareForce = read(project, FORMAT_CONFIG);
      run(project, ['update', `--force=${FORMAT_CONFIG}`]);
      // ASSERT
      expect(afterBareForce).toBe(EDITED);
      expect(read(project, FORMAT_CONFIG)).toBe(shipped);
    });
  });
});
