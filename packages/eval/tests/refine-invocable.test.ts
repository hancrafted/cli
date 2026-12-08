import { describe, expect, it } from 'vitest';
import { git, makeDir, runBash, writeTree } from '../skills/refine/scripts/test-helpers.ts';

const USER_ONLY = '---\nname: grilling\ndescription: x\ndisable-model-invocation: true\n---\n\n# Body\n';
const OPEN = '---\nname: grilling\ndescription: x\n---\n\n# Body\n';

function repo(files: Record<string, string>): string {
  const dir = makeDir('invocable');
  git(dir, ['init', '-q', '-b', 'main']);
  writeTree(dir, files);
  return dir;
}

describe('success cases', () => {
  it('prints invocable for a skill without the flag', () => {
    // ARRANGE
    const dir = repo({ '.agents/skills/grilling/SKILL.md': OPEN });
    // ACT
    const result = runBash('invocable.sh', ['grilling'], dir);
    // ASSERT
    expect(result.code).toBe(0);
    expect(result.stdout.trim()).toBe('invocable');
  });

  it('prints user-only for disable-model-invocation: true', () => {
    // ARRANGE
    const dir = repo({ '.agents/skills/grilling/SKILL.md': USER_ONLY });
    // ACT
    const result = runBash('invocable.sh', ['grilling'], dir);
    // ASSERT
    expect(result.stdout.trim()).toBe('user-only');
  });

  it('prints missing when no copy is installed', () => {
    // ARRANGE
    const dir = repo({});
    // ACT
    const result = runBash('invocable.sh', ['grilling'], dir);
    // ASSERT
    expect(result.code).toBe(0);
    expect(result.stdout.trim()).toBe('missing');
  });

  it('finds the skill under .claude/skills', () => {
    // ARRANGE
    const dir = repo({ '.claude/skills/grilling/SKILL.md': USER_ONLY });
    // ACT
    const result = runBash('invocable.sh', ['grilling'], dir);
    // ASSERT
    expect(result.stdout.trim()).toBe('user-only');
  });
});

describe('failure cases', () => {
  it('refuses a call without a skill name', () => {
    // ARRANGE
    const dir = repo({});
    // ACT
    const result = runBash('invocable.sh', [], dir);
    // ASSERT
    expect(result.code).toBe(2);
    expect(result.stderr).toContain('Usage');
  });

  it('prints missing for a folder without SKILL.md', () => {
    // ARRANGE
    const dir = repo({ '.agents/skills/grilling/notes.md': 'x\n' });
    // ACT
    const result = runBash('invocable.sh', ['grilling'], dir);
    // ASSERT
    expect(result.stdout.trim()).toBe('missing');
  });
});

describe('edge cases', () => {
  it('prefers .agents/skills over .claude/skills', () => {
    // ARRANGE
    const dir = repo({
      '.agents/skills/grilling/SKILL.md': OPEN,
      '.claude/skills/grilling/SKILL.md': USER_ONLY,
    });
    // ACT
    const result = runBash('invocable.sh', ['grilling'], dir);
    // ASSERT
    expect(result.stdout.trim()).toBe('invocable');
  });

  it('ignores the flag when it appears in the body, not the frontmatter', () => {
    // ARRANGE
    const body = '---\nname: grilling\n---\n\ndisable-model-invocation: true\n';
    const dir = repo({ '.agents/skills/grilling/SKILL.md': body });
    // ACT
    const result = runBash('invocable.sh', ['grilling'], dir);
    // ASSERT
    expect(result.stdout.trim()).toBe('invocable');
  });

  it('treats disable-model-invocation: false as invocable', () => {
    // ARRANGE
    const front = '---\nname: grilling\ndisable-model-invocation: false\n---\n';
    const dir = repo({ '.agents/skills/grilling/SKILL.md': front });
    // ACT
    const result = runBash('invocable.sh', ['grilling'], dir);
    // ASSERT
    expect(result.stdout.trim()).toBe('invocable');
  });

  it.each(['disable-model-invocation: true ', 'disable-model-invocation:   true', 'disable-model-invocation:\ttrue\t'])(
    'tolerates spacing in %j',
    (line) => {
      // ARRANGE
      const dir = repo({ '.agents/skills/grilling/SKILL.md': `---\nname: grilling\n${line}\n---\n` });
      // ACT
      const result = runBash('invocable.sh', ['grilling'], dir);
      // ASSERT
      expect(result.stdout.trim()).toBe('user-only');
    },
  );

  it('reads CRLF frontmatter', () => {
    // ARRANGE
    const crlf = '---\r\nname: grilling\r\ndisable-model-invocation: true\r\n---\r\n';
    const dir = repo({ '.agents/skills/grilling/SKILL.md': crlf });
    // ACT
    const result = runBash('invocable.sh', ['grilling'], dir);
    // ASSERT
    expect(result.stdout.trim()).toBe('user-only');
  });

  it('resolves the repo root from a subfolder', () => {
    // ARRANGE
    const dir = repo({ '.agents/skills/grilling/SKILL.md': USER_ONLY, 'sub/dir/keep': 'x\n' });
    // ACT
    const result = runBash('invocable.sh', ['grilling'], `${dir}/sub/dir`);
    // ASSERT
    expect(result.stdout.trim()).toBe('user-only');
  });
});
