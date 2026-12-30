import { describe, expect, it } from 'vitest';
import { git, writeFiles } from '../../../tooling/suites/acceptance/support/hancrafted.ts';
import {
  checksRun,
  commitAll,
  configure,
  forgetChecks,
  type Project,
  projectOnBranch,
  pushHook,
  pushLine,
  verify,
} from './support/stand-in-project.ts';

const OTHER_LOCKFILE = '{"name":"project","lockfileVersion":3,"packages":{}}\n';

function projectWithNewDocument(): Project {
  const project = projectOnBranch();
  writeFiles(project.folder, { 'docs/guide.md': 'A better guide\n' });
  commitAll(project, 'documents');
  return project;
}

const head = (project: Project): string => git(project.folder, 'rev-parse', 'HEAD');

describe('success cases', () => {
  it('lets a push through without a rerun after a run by hand passed', () => {
    // ARRANGE
    const project = projectWithNewDocument();
    const byHand = verify(project, 'push');
    const ranByHand = checksRun(project);
    forgetChecks(project);

    // ACT
    const hook = pushHook(project, pushLine(head(project), 'topic'));

    // ASSERT
    expect([byHand.status, hook.status]).toEqual([0, 0]);
    expect(ranByHand).toContain('docs-check');
    expect(checksRun(project).join('')).toBe('');
  });

  it('lets the second push of a commit through after the hook passed it', () => {
    // ARRANGE
    const project = projectWithNewDocument();
    const line = pushLine(head(project), 'topic');
    pushHook(project, line);
    forgetChecks(project);

    // ACT
    const second = pushHook(project, line);

    // ASSERT
    expect(second.status).toBe(0);
    expect(checksRun(project).join('')).toBe('');
  });
});

describe('failure cases', () => {
  it('checks again when the run by hand failed', () => {
    // ARRANGE
    const project = projectWithNewDocument();
    writeFiles(project.folder, { 'docs-check.fails': '' });
    const broken = commitAll(project, 'broken');
    verify(project, 'push');
    forgetChecks(project);

    // ACT
    const hook = pushHook(project, pushLine(broken, 'topic'));

    // ASSERT
    expect(hook.status).toBe(1);
    expect(checksRun(project)).toContain('docs-check');
  });

  it.each([
    ['a file', { 'notes.txt': 'not committed\n' }],
    ['the lockfile', { 'package-lock.json': OTHER_LOCKFILE }],
  ])('checks again when the run by hand saw an uncommitted change of %s', (_what, change) => {
    // ARRANGE
    const project = projectWithNewDocument();
    writeFiles(project.folder, change);
    const byHand = verify(project, 'push');
    git(project.folder, 'reset', '--quiet', '--hard');
    git(project.folder, 'clean', '--quiet', '--force');
    forgetChecks(project);

    // ACT
    const hook = pushHook(project, pushLine(head(project), 'topic'));

    // ASSERT
    expect([byHand.status, hook.status]).toEqual([0, 0]);
    expect(checksRun(project)).toContain('docs-check');
  });

  it.each([
    ['the code', (project: Project) => writeFiles(project.folder, { 'src/sum.ts': 'export {};\n' })],
    ['the config', (project: Project) => configure(project, { testBudgetMilliseconds: 4000 })],
  ])('checks again after a commit that changes %s', (_what, change) => {
    // ARRANGE
    const project = projectWithNewDocument();
    verify(project, 'push');
    change(project);
    const next = commitAll(project, 'next');
    forgetChecks(project);

    // ACT
    const hook = pushHook(project, pushLine(next, 'topic'));

    // ASSERT
    expect(hook.status).toBe(0);
    expect(checksRun(project)).toContain('docs-check');
  });

  it('checks again when a commit was made while the run by hand was going', () => {
    // ARRANGE
    const project = projectOnBranch();
    const marker = `${project.log}.committed`;
    const identity = '-c user.name=Test -c user.email=test@example.com';
    const commitBroken = `touch "${marker}" tsc.fails; git add tsc.fails; git ${identity} commit --quiet -m broken`;
    const script = `if [ ! -e "${marker}" ]; then ${commitBroken}; fi`;
    const committing = { name: 'committing', command: 'sh', args: ['-c', script], plans: ['push'] };
    configure(project, { extraChecks: [committing] });
    const checked = commitAll(project, 'committing');
    const byHand = verify(project, 'push');
    forgetChecks(project);

    // ACT
    const hook = pushHook(project, pushLine(head(project), 'topic'));

    // ASSERT
    expect(byHand.status).toBe(0);
    expect(head(project)).not.toBe(checked);
    expect(hook.status).toBe(1);
    expect(checksRun(project)).toContain('tsc');
  });

  it('checks again when the run by hand saw a change that is hidden from git status', () => {
    // ARRANGE
    const project = projectWithNewDocument();
    git(project.folder, 'update-index', '--assume-unchanged', 'src/sum.ts');
    writeFiles(project.folder, { 'src/sum.ts': 'export {};\n' });
    const byHand = verify(project, 'push');
    forgetChecks(project);

    // ACT
    const hook = pushHook(project, pushLine(head(project), 'topic'));

    // ASSERT
    expect([byHand.status, hook.status]).toEqual([0, 0]);
    expect(checksRun(project)).toContain('docs-check');
  });
});

describe('edge cases', () => {
  it('checks again for a push to the base branch, which needs a build that the run by hand left out', () => {
    // ARRANGE
    const project = projectOnBranch();
    verify(project, 'push');
    const builtByHand = checksRun(project).includes('build-check');
    forgetChecks(project);

    // ACT
    const hook = pushHook(project, pushLine(head(project), 'main'));

    // ASSERT
    expect(builtByHand).toBe(false);
    expect(hook.status).toBe(0);
    expect(checksRun(project)).toContain('build-check');
  });

  it('lets a passed commit through although the checkout has another lockfile now', () => {
    // ARRANGE
    const project = projectWithNewDocument();
    const passed = head(project);
    verify(project, 'push');
    writeFiles(project.folder, { 'package-lock.json': OTHER_LOCKFILE });

    // ACT
    const hook = pushHook(project, pushLine(passed, 'topic'));

    // ASSERT
    expect(hook.status).toBe(0);
  });
});
