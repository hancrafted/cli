import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { bashRunner, makeDir, writeTree } from './test-helpers.ts';

const runBash = bashRunner(import.meta.dirname);

const WORKFLOW = [
  'phases:',
  '  explore:',
  '    skills: [grilling]',
  '    override: overrides/explore.md',
  'grilling_format: overrides/grilling-format.md',
  'review:',
  '  override: |',
  '    Every Acceptance Criterion names a user story.',
  '',
].join('\n');

function home(files: Record<string, string>): string {
  const dir = makeDir('paths');
  writeTree(dir, files);
  return dir;
}

describe('success cases', () => {
  it('passes when every path in workflow.yml resolves relative to the home', async () => {
    // ARRANGE
    const dir = home({
      'workflow.yml': WORKFLOW,
      'overrides/explore.md': '# Explore\n',
      'overrides/grilling-format.md': '# Grilling format\n',
    });
    const expected = 'Paths: ok';
    // ACT
    const result = await runBash('paths.sh', [dir], dir);
    // ASSERT
    expect(result.code).toBe(0);
    expect(result.stdout).toContain(expected);
  });
});

describe('failure cases', () => {
  it('names a path that does not resolve relative to the home', async () => {
    // ARRANGE
    const dir = home({ 'workflow.yml': WORKFLOW, 'overrides/grilling-format.md': '# Grilling format\n' });
    const expected = 'Unresolved: override: overrides/explore.md (workflow.yml:4)';
    // ACT
    const result = await runBash('paths.sh', [dir], dir);
    // ASSERT
    expect(result.code).toBe(1);
    expect(result.stdout).toContain(expected);
  });

  it('names a home file that points into an installed skill', async () => {
    // ARRANGE
    const dir = home({
      'workflow.yml': WORKFLOW,
      'overrides/explore.md': '# Explore\n',
      'overrides/grilling-format.md': 'Follow `.claude/skills/refine/references/grilling-format.md`.\n',
    });
    const expected = 'Skill path: overrides/grilling-format.md:1';
    // ACT
    const result = await runBash('paths.sh', [dir], dir);
    // ASSERT
    expect(result.code).toBe(1);
    expect(result.stdout).toContain(expected);
  });

  it("names an override that resolves outside the home's overrides folder", async () => {
    // ARRANGE
    const workflow = WORKFLOW.replace('override: overrides/explore.md', 'override: references/teaching.md');
    const dir = home({
      'workflow.yml': workflow,
      'references/teaching.md': '# Teaching\n',
      'overrides/grilling-format.md': '# Grilling format\n',
    });
    const expected = 'Outside overrides/: override: references/teaching.md (workflow.yml:4)';
    // ACT
    const result = await runBash('paths.sh', [dir], dir);
    // ASSERT
    expect(result.code).toBe(1);
    expect(result.stdout).toContain(expected);
  });

  it('names a grilling format that climbs out of the overrides folder', async () => {
    // ARRANGE
    const workflow = WORKFLOW.replace(
      'grilling_format: overrides/grilling-format.md',
      'grilling_format: overrides/../grilling-format.md',
    );
    const dir = home({
      'workflow.yml': workflow,
      'overrides/explore.md': '# Explore\n',
      'grilling-format.md': '# Grilling format\n',
    });
    const expected = 'Outside overrides/: grilling_format: overrides/../grilling-format.md (workflow.yml:5)';
    // ACT
    const result = await runBash('paths.sh', [dir], dir);
    // ASSERT
    expect(result.code).toBe(1);
    expect(result.stdout).toContain(expected);
  });

  it('refuses a home without workflow.yml', async () => {
    // ARRANGE
    const dir = home({});
    const expected = 'No workflow.yml';
    const usageExit = 2;
    // ACT
    const result = await runBash('paths.sh', [dir], dir);
    // ASSERT
    expect(result.code).toBe(usageExit);
    expect(result.stderr).toContain(expected);
  });
});

describe('edge cases', () => {
  it('flags a repo-relative path into the old home as unresolved', async () => {
    // ARRANGE
    const workflow = WORKFLOW.replace('override: overrides/explore.md', 'override: docs/refine/overrides/explore.md');
    const dir = home({
      'workflow.yml': workflow,
      'overrides/explore.md': '# Explore\n',
      'overrides/grilling-format.md': '# Grilling format\n',
    });
    const expected = 'Unresolved: override: docs/refine/overrides/explore.md';
    // ACT
    const result = await runBash('paths.sh', [dir], dir);
    // ASSERT
    expect(result.code).toBe(1);
    expect(result.stdout).toContain(expected);
  });

  it('skips the local folder, which the Refiner owns', async () => {
    // ARRANGE
    const dir = home({
      'workflow.yml': WORKFLOW,
      'overrides/explore.md': '# Explore\n',
      'overrides/grilling-format.md': '# Grilling format\n',
      'local/notes.md': 'see .agents/skills/refine/\n',
    });
    const expected = 'Paths: ok';
    // ACT
    const result = await runBash('paths.sh', [join(dir)], dir);
    // ASSERT
    expect(result.code).toBe(0);
    expect(result.stdout).toContain(expected);
  });

  it('ignores an empty or commented override', async () => {
    // ARRANGE
    const dir = home({ 'workflow.yml': "review:\n  override: ''\n# override: overrides/spec.md\n" });
    const expected = 'Paths: ok';
    // ACT
    const result = await runBash('paths.sh', [dir], dir);
    // ASSERT
    expect(result.code).toBe(0);
    expect(result.stdout).toContain(expected);
  });
});
