import { describe, expect, it } from 'vitest';
import { dirtySkillWarning, watchedFolders } from './dirty-skill.pure.ts';

describe('success cases', () => {
  it('names the dirty files, says HEAD is graded and offers commit or --ref', () => {
    // ARRANGE
    const files = ['skills/refine/SKILL.md', 'skills/refine/notes.md'];

    // ACT
    const warning = dirtySkillWarning('skills/refine', files);

    // ASSERT
    expect(warning).toContain('skills/refine has uncommitted changes: skills/refine/SKILL.md, skills/refine/notes.md');
    expect(warning).toContain('grades the committed HEAD');
    expect(warning).toContain('commit them or pass --ref');
  });

  it('watches the collection folder from the repository top, and no single skill folder', () => {
    // ARRANGE
    const providers = [{ skills: { folder: 'skills/principles' } }];
    const watched = [{ folder: 'skills/principles', pathspec: ':(top)skills/principles' }];

    // ACT
    const folders = watchedFolders('principle-shift-left', providers);

    // ASSERT
    expect(folders).toEqual(watched);
  });
});

describe('failure cases', () => {
  it('says nothing for a skill with no uncommitted changes', () => {
    // ARRANGE
    const files: string[] = [];

    // ACT
    const warning = dirtySkillWarning('skills/refine', files);

    // ASSERT
    expect(warning).toBeUndefined();
  });
});

describe('edge cases', () => {
  it('lists the first ten files and counts the rest', () => {
    // ARRANGE
    const files = Array.from({ length: 13 }, (_, index) => `skills/refine/f${index}.md`);

    // ACT
    const warning = dirtySkillWarning('skills/refine', files);

    // ASSERT
    expect(warning).toContain('skills/refine/f9.md');
    expect(warning).not.toContain('skills/refine/f10.md');
    expect(warning).toContain('and 3 more');
  });
});
