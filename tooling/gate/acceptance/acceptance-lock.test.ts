import { existsSync, mkdirSync, renameSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { git, type Outcome, type Variables, writeFiles } from '../../suites/acceptance/support/hancrafted.ts';
import { editText, runScript, smallProject } from '../../suites/acceptance/support/project.ts';

const SUITE = 'packages/pool/acceptance';
const TEST = `${SUITE}/pool.test.ts`;
const EXPECTED = `${SUITE}/expected/pool.json`;
const TOOL_TEST = 'tooling/stamp/acceptance/stamp.test.ts';
const HELPER = `${SUITE}/support/pool.ts`;
const CONFORMANCE = 'packages/pool/fixtures/conformance/one/expected.json';
const LINK = `${SUITE}/expected/linked.json`;
const MOVED_SUITE = 'tooling/pool/acceptance';
const APPROVED_IN = 'https://github.com/hancrafted/cli/issues/98';
const OPEN_GAP = `it.fails('waits', () => {\n  expect(wait()).toBe(3);\n});\n`;
const CLOSED_GAP = `it('waits', () => {\n  expect(wait()).toBe(3);\n});\n`;
const FILES = {
  [TEST]: `it('leases', () => {\n  expect(lease()).toBe(1);\n});\n${OPEN_GAP}`,
  [EXPECTED]: '{ "slots": 4 }\n',
  [`${SUITE}/expected/twin.json`]: '{ "slots": 4 }\n',
  [HELPER]: 'export const patience = 1;\n',
  [CONFORMANCE]: '{ "valid": true }\n',
  [TOOL_TEST]: `it('stamps', () => {\n  expect(stamp()).toBe(2);\n});\n`,
  'packages/pool/src/pool.ts': 'export const lease = 1;\n',
};

function commit(folder: string): void {
  git(folder, 'add', '--all');
  git(folder, 'commit', '--quiet', '--message', 'change');
}

function branchFromMain(): string {
  const folder = smallProject({ '.gitignore': 'node_modules\n', ...FILES });
  symlinkSync('pool.json', join(folder, LINK));
  git(folder, 'init', '--quiet');
  commit(folder);
  git(folder, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
  return folder;
}

const checkLock = (cwd: string, env: Variables = {}): Outcome => runScript('check:acceptance-lock', { cwd, env });

function approveWhatIsPrinted(folder: string, { stderr }: Outcome, approvedIn: string): void {
  const named = [...stderr.matchAll(/[\w./-]+\.json/g)].map(([path]) => path);
  const list = named.find((path) => path !== EXPECTED && existsSync(join(folder, path))) ?? '';
  const sha256 = /\b[0-9a-f]{64}\b/.exec(stderr)?.[0] ?? '';
  writeFiles(folder, { [list]: JSON.stringify([{ path: EXPECTED, sha256, approvedIn }]) });
}

function moveSuite(folder: string): void {
  mkdirSync(join(folder, 'tooling/pool'), { recursive: true });
  renameSync(join(folder, SUITE), join(folder, MOVED_SUITE));
}

describe('success cases', () => {
  it('accepts a new file in a suite', () => {
    // ARRANGE
    const folder = branchFromMain();
    writeFiles(folder, { [`${SUITE}/lease.test.ts`]: `it('is new', () => {});\n` });
    commit(folder);

    // ACT
    const outcome = checkLock(folder);

    // ASSERT
    expect(outcome.status).toBe(0);
  });

  it('accepts a gap that is closed because only .fails is gone', () => {
    // ARRANGE
    const folder = branchFromMain();
    editText(folder, TEST, (text) => text.replace(OPEN_GAP, CLOSED_GAP));
    commit(folder);

    // ACT
    const outcome = checkLock(folder);

    // ASSERT
    expect(outcome.status).toBe(0);
  });

  it('accepts a suite that moves as a whole to a new folder', () => {
    // ARRANGE
    const folder = branchFromMain();
    moveSuite(folder);
    commit(folder);

    // ACT
    const outcome = checkLock(folder);

    // ASSERT
    expect(outcome.status).toBe(0);
  });

  it('accepts a change once the entry that it asked for links the approval', () => {
    // ARRANGE
    const folder = branchFromMain();
    writeFiles(folder, { [EXPECTED]: '{ "slots": 5 }\n' });
    const refused = checkLock(folder);
    approveWhatIsPrinted(folder, refused, APPROVED_IN);

    // ACT
    const outcome = checkLock(folder);

    // ASSERT
    expect(refused.status).toBe(1);
    expect(outcome.status).toBe(0);
  });
});

describe('failure cases', () => {
  it.each([
    ['another expected value in a test', TEST, (text: string) => text.replace('toBe(1)', 'toBe(2)')],
    ['another expected file', EXPECTED, (text: string) => text.replace('4', '5')],
    ['a new test in an existing file', TEST, (text: string) => `${text}it('is new', () => {});\n`],
    ['a test that is marked as a gap', TEST, (text: string) => text.replace(`it('leases'`, `it.fails('leases'`)],
    ['another helper of a suite', HELPER, (text: string) => text.replace('1', '2')],
    ['another expected answer of the conformance cases', CONFORMANCE, (text: string) => text.replace('true', 'false')],
    ['a change in the suite of a tooling folder', TOOL_TEST, (text: string) => text.replace('toBe(2)', 'toBe(3)')],
  ])('refuses %s and names the file', (_label, path, edit) => {
    // ARRANGE
    const folder = branchFromMain();
    editText(folder, path, edit);
    commit(folder);

    // ACT
    const outcome = checkLock(folder);

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outcome.stderr).toContain(path);
  });

  it('refuses another expected value that comes with a closed gap', () => {
    // ARRANGE
    const folder = branchFromMain();
    editText(folder, TEST, (text) => text.replace(OPEN_GAP, CLOSED_GAP.replace('toBe(3)', 'toBe(4)')));
    commit(folder);

    // ACT
    const outcome = checkLock(folder);

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outcome.stderr).toContain(TEST);
  });

  it('refuses another expected value that comes with the move of the suite', () => {
    // ARRANGE
    const folder = branchFromMain();
    moveSuite(folder);
    editText(folder, `${MOVED_SUITE}/pool.test.ts`, (text) => text.replace('toBe(1)', 'toBe(2)'));
    commit(folder);

    // ACT
    const outcome = checkLock(folder);

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outcome.stderr).toContain(TEST);
  });

  it('refuses a link that leads to another file, also when both files have the same text', () => {
    // ARRANGE
    const folder = branchFromMain();
    rmSync(join(folder, LINK));
    symlinkSync('twin.json', join(folder, LINK));
    commit(folder);

    // ACT
    const outcome = checkLock(folder);

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outcome.stderr).toContain(LINK);
  });

  it('fails when there is no branch to compare with', () => {
    // ARRANGE
    const folder = branchFromMain();
    writeFiles(folder, { [EXPECTED]: '{ "slots": 5 }\n' });
    commit(folder);
    git(folder, 'update-ref', '-d', 'refs/remotes/origin/main');

    // ACT
    const outcome = checkLock(folder);

    // ASSERT
    expect(outcome.status).not.toBe(0);
  });

  it('refuses a file that changed again after its approval', () => {
    // ARRANGE
    const folder = branchFromMain();
    writeFiles(folder, { [EXPECTED]: '{ "slots": 5 }\n' });
    approveWhatIsPrinted(folder, checkLock(folder), APPROVED_IN);
    const approved = checkLock(folder);
    writeFiles(folder, { [EXPECTED]: '{ "slots": 6 }\n' });

    // ACT
    const outcome = checkLock(folder);

    // ASSERT
    expect(approved.status).toBe(0);
    expect(outcome.status).toBe(1);
    expect(outcome.stderr).toContain(EXPECTED);
  });

  it('refuses a deleted file', () => {
    // ARRANGE
    const folder = branchFromMain();
    rmSync(join(folder, EXPECTED));
    commit(folder);

    // ACT
    const outcome = checkLock(folder);

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outcome.stderr).toContain(EXPECTED);
  });

  it('refuses an approval that links no issue or pull request', () => {
    // ARRANGE
    const folder = branchFromMain();
    writeFiles(folder, { [EXPECTED]: '{ "slots": 5 }\n' });
    approveWhatIsPrinted(folder, checkLock(folder), 'the Maintainer said so');

    // ACT
    const outcome = checkLock(folder);

    // ASSERT
    expect(outcome.status).not.toBe(0);
  });

  it('refuses a second use of an approval that the target branch already holds', () => {
    // ARRANGE
    const folder = branchFromMain();
    const original = FILES[EXPECTED];
    writeFiles(folder, { [EXPECTED]: '{ "slots": 5 }\n' });
    approveWhatIsPrinted(folder, checkLock(folder), APPROVED_IN);
    writeFiles(folder, { [EXPECTED]: original });
    commit(folder);
    git(folder, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
    writeFiles(folder, { [EXPECTED]: '{ "slots": 5 }\n' });

    // ACT
    const outcome = checkLock(folder);

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outcome.stderr).toContain(EXPECTED);
  });
});

describe('edge cases', () => {
  it('refuses a change that is not committed yet', () => {
    // ARRANGE
    const folder = branchFromMain();
    writeFiles(folder, { [EXPECTED]: '{ "slots": 5 }\n' });

    // ACT
    const outcome = checkLock(folder);

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outcome.stderr).toContain(EXPECTED);
  });

  it('leaves a file outside every suite alone', () => {
    // ARRANGE
    const folder = branchFromMain();
    writeFiles(folder, { 'packages/pool/src/pool.ts': 'export const lease = 2;\n' });
    commit(folder);

    // ACT
    const outcome = checkLock(folder);

    // ASSERT
    expect(outcome.status).toBe(0);
  });

  it('accepts a branch that lacks a suite which the target got later', () => {
    // ARRANGE
    const folder = branchFromMain();
    const start = git(folder, 'rev-parse', 'HEAD');
    writeFiles(folder, { 'packages/later/acceptance/later.test.ts': `it('is later', () => {});\n` });
    commit(folder);
    git(folder, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
    git(folder, 'reset', '--quiet', '--hard', start);

    // ACT
    const outcome = checkLock(folder);

    // ASSERT
    expect(outcome.status).toBe(0);
  });

  it('compares with the target branch of the pull request that CI names', () => {
    // ARRANGE
    const folder = branchFromMain();
    writeFiles(folder, { [EXPECTED]: '{ "slots": 5 }\n' });
    commit(folder);
    git(folder, 'update-ref', 'refs/remotes/origin/release', 'HEAD');

    // ACT
    const againstMain = checkLock(folder, { GITHUB_BASE_REF: 'main' });
    const againstRelease = checkLock(folder, { GITHUB_BASE_REF: 'release' });

    // ASSERT
    expect(againstMain.status).toBe(1);
    expect(againstRelease.status).toBe(0);
  });
});
