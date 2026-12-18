import { describe, expect, it } from 'vitest';
import {
  SKIPPED_HOOKS_GIT_PATH,
  parseSkippedHook,
  skipMarkerShell,
  skippedHookLine,
  skippedHookText,
} from './skipped-hook.pure.ts';

const MARKER =
  'hook=pre-push\ntool=hancrafted\ncommand=hancrafted verify push --from-hook\nskipped_at=2026-12-18T09:00:00Z\nhead=abc\n';

describe('success cases', () => {
  describe('parseSkippedHook', () => {
    it('reads every key of a marker', () => {
      // ARRANGE
      const path = '/r/.git/hancrafted/skipped/pre-push';
      // ACT
      const marker = parseSkippedHook('pre-push', path, MARKER);
      // ASSERT
      expect(marker).toEqual({
        hook: 'pre-push',
        tool: 'hancrafted',
        command: 'hancrafted verify push --from-hook',
        skippedAt: '2026-12-18T09:00:00Z',
        head: 'abc',
        path,
      });
    });
  });

  describe('skippedHookText', () => {
    it('words one sentence naming hook, command, time, tool, head and how to clear it', () => {
      // ARRANGE
      const marker = parseSkippedHook('pre-push', '/p', MARKER);
      // ACT
      const text = skippedHookText(marker);
      // ASSERT
      expect(text).toBe(
        'the pre-push hook skipped hancrafted verify push --from-hook on 2026-12-18T09:00:00Z because hancrafted was not installed, so commits since abc went unchecked; the next push with hancrafted installed clears it, or delete /p',
      );
    });
  });

  describe('skipMarkerShell', () => {
    it('keeps the git path of the markers in the locate line', () => {
      // ARRANGE
      const hook = 'pre-commit';
      // ACT
      const shell = skipMarkerShell(hook, 'hancrafted', 'hancrafted verify commit --from-hook');
      // ASSERT
      expect(shell.locate).toContain(`${SKIPPED_HOOKS_GIT_PATH}/pre-commit`);
      expect(shell.onSkip).toContain('hancrafted verify commit --from-hook');
      expect(shell.onPass).toContain('rm -f');
    });
  });
});

describe('failure cases', () => {
  describe('skippedHookLine with a marker that cannot be read', () => {
    it('names the hook, the path and the code, and how to clear it', () => {
      // ARRANGE
      const read = { kind: 'failed', code: 'EISDIR' } as const;
      // ACT
      const line = skippedHookLine('pre-push', '/p', read);
      // ASSERT
      expect(line).toBe(
        'the pre-push hook left a marker at /p that could not be read (EISDIR); delete it once the pre-push check has run',
      );
    });
  });

  describe('parseSkippedHook with a marker that has no keys', () => {
    it('reports unknown for every missing value', () => {
      // ARRANGE
      const text = 'garbage\n';
      // ACT
      const marker = parseSkippedHook('pre-commit', '/p', text);
      // ASSERT
      expect(marker).toMatchObject({ tool: 'unknown', command: 'unknown', skippedAt: 'unknown', head: undefined });
    });
  });
});

describe('edge cases', () => {
  describe('skippedHookLine with a missing marker', () => {
    it('says nothing', () => {
      // ARRANGE
      const read = { kind: 'missing' } as const;
      // ACT
      const line = skippedHookLine('pre-commit', '/p', read);
      // ASSERT
      expect(line).toBeUndefined();
    });
  });

  describe('skippedHookLine with a readable marker', () => {
    it('words the marker as skippedHookText does', () => {
      // ARRANGE
      const read = { kind: 'text', text: MARKER } as const;
      // ACT
      const line = skippedHookLine('pre-push', '/p', read);
      // ASSERT
      expect(line).toBe(skippedHookText(parseSkippedHook('pre-push', '/p', MARKER)));
    });
  });

  describe('skipMarkerShell for pre-push', () => {
    it('records the remote-tracking tip instead of HEAD', () => {
      // ARRANGE
      const hook = 'pre-push';
      // ACT
      const shell = skipMarkerShell(hook, 'hancrafted', 'c');
      // ASSERT
      expect(shell.onSkip).toContain("'@{push}'");
      expect(shell.onSkip).not.toContain('verify --quiet HEAD');
    });
  });

  describe('skippedHookText with no head', () => {
    it('leaves the commit range out', () => {
      // ARRANGE
      const marker = parseSkippedHook('pre-commit', '/p', 'tool=lint-staged\ncommand=c\nskipped_at=t\nhead=\n');
      // ACT
      const text = skippedHookText(marker);
      // ASSERT
      expect(text).toContain('so commits went unchecked');
      expect(text).toContain('the next commit with lint-staged installed');
    });
  });

  describe('skipMarkerShell with a single quote in the command', () => {
    it('escapes it', () => {
      // ARRANGE
      const command = "echo 'x'";
      // ACT
      const shell = skipMarkerShell('pre-commit', 't', command);
      // ASSERT
      expect(shell.onSkip).toContain(`'echo '\\''x'\\'''`);
    });
  });
});
