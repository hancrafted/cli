import { describe, expect, it } from 'vitest';

import { missingPromptfoo, PROMPTFOO_BUILT_AGAINST, versionOf, versionWarning } from './promptfoo-version.pure.ts';

describe('success cases', () => {
  describe('versionWarning', () => {
    it('says nothing for the version the harness is built against', () => {
      // ARRANGE
      const installed = PROMPTFOO_BUILT_AGAINST;

      // ACT
      const warning = versionWarning(installed);

      // ASSERT
      expect(warning).toBeUndefined();
    });
  });

  describe('versionOf', () => {
    it('reads the version from what promptfoo --version prints', () => {
      // ARRANGE
      const output = '0.128.0\n';

      // ACT
      const version = versionOf(output);

      // ASSERT
      expect(version).toBe('0.128.0');
    });
  });
});

describe('failure cases', () => {
  describe('versionWarning', () => {
    it.each([
      ['an older', '0.127.0'],
      ['a newer', '0.129.0'],
    ])(
      'names %s installed version %s, the built-against version and the command that matches them',
      (_direction, installed) => {
        // ARRANGE
        const named = `promptfoo ${installed} is installed`;

        // ACT
        const warning = versionWarning(installed);

        // ASSERT
        expect(warning).toContain(named);
        expect(warning).toContain(`built against ${PROMPTFOO_BUILT_AGAINST}`);
        expect(warning).toContain(`npm install --save-dev promptfoo@${PROMPTFOO_BUILT_AGAINST}`);
      },
    );
  });

  describe('missingPromptfoo', () => {
    it('names the command and the version that installs promptfoo', () => {
      // ARRANGE
      const repo = '/project';

      // ACT
      const message = missingPromptfoo(repo);

      // ASSERT
      expect(message).toContain('not installed for /project');
      expect(message).toContain(`npm install --save-dev promptfoo@${PROMPTFOO_BUILT_AGAINST}`);
    });
  });
});

describe('edge cases', () => {
  describe('versionWarning', () => {
    it('warns when the version cannot be read', () => {
      // ARRANGE
      const unreadable = versionOf('no version here');

      // ACT
      const warning = versionWarning(unreadable);

      // ASSERT
      expect(warning).toContain('unreadable version');
    });
  });
});
