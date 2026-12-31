import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { answerOf, prepare } from '../../../tooling/acceptance/cases.ts';
import { git, REPOSITORY, runHancrafted } from '../../../tooling/acceptance/hancrafted.ts';
import { treeOf } from '../../../tooling/acceptance/layers.ts';
import { support } from './support/setups.ts';

const SUITE = join(REPOSITORY, 'packages/init/acceptance');
const KEEPING_CASE = 'update/success/keep-a-block';
const GUIDE = 'AGENTS.md';
const OWN_TEXT = 'Our own rule.';
const SHIPPED = join(SUITE, 'projects/agent-docs/files');

const guideOf = (project: string): string => readFileSync(join(project, GUIDE), 'utf8');

function projectThatKeepsABlock() {
  const testCase = { title: KEEPING_CASE, suite: SUITE, folder: join(SUITE, 'cases', KEEPING_CASE) };
  const prepared = prepare(testCase, support);
  const first = answerOf(prepared);
  if (first.exit !== 0) throw new Error(`${KEEPING_CASE} exited ${first.exit}: ${first.stderr}`);
  git(prepared.project, 'add', '--all');
  git(prepared.project, 'commit', '--quiet', '--message', 'keep the block');
  return { cwd: prepared.project, env: prepared.env };
}

describe('success cases', () => {
  it('update --force=AGENTS.md puts the shipped block back over a kept block', () => {
    // ARRANGE
    const project = projectThatKeepsABlock();
    const before = guideOf(project.cwd);
    const shipped = guideOf(SHIPPED);

    // ACT
    const answer = runHancrafted(['update', '--force=AGENTS.md'], project);

    // ASSERT
    expect(before).toContain(OWN_TEXT);
    expect(answer.status).toBe(0);
    expect(guideOf(project.cwd)).toBe(shipped);
  });
});

describe('failure cases', () => {
  it('reports a new edit as a conflict after named force takes the block back', () => {
    // ARRANGE
    const project = projectThatKeepsABlock();
    const edited = guideOf(project.cwd).replace(OWN_TEXT, 'A new rule after restoring the block.');
    const restored = runHancrafted(['update', '--force=AGENTS.md'], project);
    const conflict = 'conflict edited block:AGENTS.md#';
    writeFileSync(join(project.cwd, GUIDE), edited);
    git(project.cwd, 'add', '--all');
    git(project.cwd, 'commit', '--quiet', '--message', 'edit the restored block');

    // ACT
    const checked = runHancrafted(['update', '--check'], project);

    // ASSERT
    expect(restored.status).toBe(0);
    expect(checked.status).toBe(1);
    expect(checked.stdout).toContain(conflict);
    expect(guideOf(project.cwd)).toBe(edited);
  });

  it.each(['update', 'update --check'])('%s leaves the kept project unchanged', (command) => {
    // ARRANGE
    const project = projectThatKeepsABlock();
    const before = treeOf(project.cwd);

    // ACT
    const answer = runHancrafted(command.split(' '), project);

    // ASSERT
    expect(before[GUIDE]).toContain(OWN_TEXT);
    expect(answer.status).toBe(0);
    expect(treeOf(project.cwd)).toEqual(before);
  });
});

describe('edge cases', () => {
  it('a bare update --force keeps the text of the user in a kept block', () => {
    // ARRANGE
    const project = projectThatKeepsABlock();
    const before = treeOf(project.cwd);

    // ACT
    const answer = runHancrafted(['update', '--force'], project);

    // ASSERT
    expect(before[GUIDE]).toContain(OWN_TEXT);
    expect(answer.status).toBe(0);
    expect(treeOf(project.cwd)).toEqual(before);
  });
});
