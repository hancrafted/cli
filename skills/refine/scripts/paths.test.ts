import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { makeDir, runBash, writeTree } from './test-helpers.ts';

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

const CONTRACT_HOME = 'docs/agents/skill-home/refine';

function homeWithContract(contract: string | undefined): { root: string; dir: string } {
  const root = makeDir('paths-contract');
  const files: Record<string, string> = {
    [`${CONTRACT_HOME}/workflow.yml`]: 'phases: {}\n',
  };
  if (contract !== undefined) files['docs/agents/issue-tracker.md'] = contract;
  writeTree(root, files);
  return { root, dir: join(root, CONTRACT_HOME) };
}

describe('success cases', () => {
  it('passes when every path in workflow.yml resolves relative to the home', () => {
    // ARRANGE
    const dir = home({
      'workflow.yml': WORKFLOW,
      'overrides/explore.md': '# Explore\n',
      'overrides/grilling-format.md': '# Grilling format\n',
    });
    const expected = 'Paths: ok';
    // ACT
    const result = runBash('paths.sh', [dir], dir);
    // ASSERT
    expect(result.code).toBe(0);
    expect(result.stdout).toContain(expected);
  });

  it('passes when Read an issue and Update an issue are present, with Linked branch optional', () => {
    // ARRANGE
    const { root, dir } = homeWithContract(
      '- **Read an issue**: `gh issue view`.\n- **Update an issue**: `gh issue edit`.\n',
    );
    const expected = 'Paths: ok';
    // ACT
    const result = runBash('paths.sh', [dir], root);
    // ASSERT
    expect(result.code).toBe(0);
    expect(result.stdout).toContain(expected);
  });

  it('accepts headings as well as bold entries', () => {
    // ARRANGE
    const { root, dir } = homeWithContract('## Read an issue\n\n## Update an issue\n\n## Linked branch\n');
    const expected = 'Paths: ok';
    // ACT
    const result = runBash('paths.sh', [dir], root);
    // ASSERT
    expect(result.code).toBe(0);
    expect(result.stdout).toContain(expected);
  });
});

describe('failure cases', () => {
  it('names a path that does not resolve relative to the home', () => {
    // ARRANGE
    const dir = home({ 'workflow.yml': WORKFLOW, 'overrides/grilling-format.md': '# Grilling format\n' });
    const expected = 'Unresolved: override: overrides/explore.md (workflow.yml:4)';
    // ACT
    const result = runBash('paths.sh', [dir], dir);
    // ASSERT
    expect(result.code).toBe(1);
    expect(result.stdout).toContain(expected);
  });

  it('names a home file that points into an installed skill', () => {
    // ARRANGE
    const dir = home({
      'workflow.yml': WORKFLOW,
      'overrides/explore.md': '# Explore\n',
      'overrides/grilling-format.md': 'Follow `.claude/skills/refine/references/grilling-format.md`.\n',
    });
    const expected = 'Skill path: overrides/grilling-format.md:1';
    // ACT
    const result = runBash('paths.sh', [dir], dir);
    // ASSERT
    expect(result.code).toBe(1);
    expect(result.stdout).toContain(expected);
  });

  it("names an override that resolves outside the home's overrides folder", () => {
    // ARRANGE
    const workflow = WORKFLOW.replace('override: overrides/explore.md', 'override: references/teaching.md');
    const dir = home({
      'workflow.yml': workflow,
      'references/teaching.md': '# Teaching\n',
      'overrides/grilling-format.md': '# Grilling format\n',
    });
    const expected = 'Outside overrides/: override: references/teaching.md (workflow.yml:4)';
    // ACT
    const result = runBash('paths.sh', [dir], dir);
    // ASSERT
    expect(result.code).toBe(1);
    expect(result.stdout).toContain(expected);
  });

  it('names a grilling format that climbs out of the overrides folder', () => {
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
    const result = runBash('paths.sh', [dir], dir);
    // ASSERT
    expect(result.code).toBe(1);
    expect(result.stdout).toContain(expected);
  });

  it('refuses a home without workflow.yml', () => {
    // ARRANGE
    const dir = home({});
    const expected = 'No workflow.yml';
    const usageExit = 2;
    // ACT
    const result = runBash('paths.sh', [dir], dir);
    // ASSERT
    expect(result.code).toBe(usageExit);
    expect(result.stderr).toContain(expected);
  });

  it('names each missing required entry and exits 1', () => {
    // ARRANGE
    const { root, dir } = homeWithContract('- **Create an issue**: `gh issue create`.\n');
    const expectedRead = 'Missing Tracker contract entry: Read an issue (docs/agents/issue-tracker.md)';
    const expectedUpdate = 'Missing Tracker contract entry: Update an issue (docs/agents/issue-tracker.md)';
    // ACT
    const result = runBash('paths.sh', [dir], root);
    // ASSERT
    expect(result.code).toBe(1);
    expect(result.stdout).toContain(expectedRead);
    expect(result.stdout).toContain(expectedUpdate);
  });
});

describe('edge cases', () => {
  it('flags a repo-relative path into the old home as unresolved', () => {
    // ARRANGE
    const workflow = WORKFLOW.replace('override: overrides/explore.md', 'override: docs/refine/overrides/explore.md');
    const dir = home({
      'workflow.yml': workflow,
      'overrides/explore.md': '# Explore\n',
      'overrides/grilling-format.md': '# Grilling format\n',
    });
    const expected = 'Unresolved: override: docs/refine/overrides/explore.md';
    // ACT
    const result = runBash('paths.sh', [dir], dir);
    // ASSERT
    expect(result.code).toBe(1);
    expect(result.stdout).toContain(expected);
  });

  it('skips the local folder, which the Refiner owns', () => {
    // ARRANGE
    const dir = home({
      'workflow.yml': WORKFLOW,
      'overrides/explore.md': '# Explore\n',
      'overrides/grilling-format.md': '# Grilling format\n',
      'local/notes.md': 'see .agents/skills/refine/\n',
    });
    const expected = 'Paths: ok';
    // ACT
    const result = runBash('paths.sh', [join(dir)], dir);
    // ASSERT
    expect(result.code).toBe(0);
    expect(result.stdout).toContain(expected);
  });

  it('ignores an empty or commented override', () => {
    // ARRANGE
    const dir = home({ 'workflow.yml': "review:\n  override: ''\n# override: overrides/spec.md\n" });
    const expected = 'Paths: ok';
    // ACT
    const result = runBash('paths.sh', [dir], dir);
    // ASSERT
    expect(result.code).toBe(0);
    expect(result.stdout).toContain(expected);
  });

  it('does not report a missing Linked branch', () => {
    // ARRANGE
    const { root, dir } = homeWithContract('- **Read an issue**: x.\n- **Update an issue**: y.\n');
    const unexpected = 'Linked branch';
    // ACT
    const result = runBash('paths.sh', [dir], root);
    // ASSERT
    expect(result.stdout).not.toContain(unexpected);
  });

  it('skips the check when the project has no Tracker contract file', () => {
    // ARRANGE
    const { root, dir } = homeWithContract(undefined);
    const expected = 'Paths: ok';
    // ACT
    const result = runBash('paths.sh', [dir], root);
    // ASSERT
    expect(result.code).toBe(0);
    expect(result.stdout).toContain(expected);
  });
});
